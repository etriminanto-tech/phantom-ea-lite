(()=> {
'use strict';
const $=id=>document.getElementById(id);
const panel=()=>document.getElementById('ml-engine-panel');
const status=msg=>{const e=$('ml-status');if(e)e.textContent=msg};
const fmt=(n,d=2)=>Number(n).toFixed(d);
function ema(a,p){if(a.length<p)return null;let v=a.slice(0,p).reduce((x,y)=>x+y,0)/p,k=2/(p+1);for(let i=p;i<a.length;i++)v=a[i]*k+v*(1-k);return v}
function rsi(a,p=14){if(a.length<=p)return 50;let g=0,l=0;for(let i=1;i<=p;i++){const d=a[i]-a[i-1];g+=Math.max(0,d);l+=Math.max(0,-d)}g/=p;l/=p;for(let i=p+1;i<a.length;i++){const d=a[i]-a[i-1];g=(g*(p-1)+Math.max(0,d))/p;l=(l*(p-1)+Math.max(0,-d))/p}return g===0&&l===0?50:l===0?100:g===0?0:100-100/(1+g/l)}
function features(bars,i){
 const c=bars.slice(0,i+1).map(x=>x.close),cur=c.at(-1),e9=ema(c,9),e21=ema(c,21),e50=ema(c,50),e200=ema(c,200);
 if([e9,e21,e50,e200].some(x=>x===null))return null;
 const rr=rsi(c),ret=(p)=>c.length>p?cur/c[c.length-1-p]-1:0;
 const m12=ema(c,12),m26=ema(c,26),prev=c.slice(0,-1),pm=ema(prev,12)-ema(prev,26);
 const macd=m12-m26;
 const win=bars.slice(Math.max(0,i-19),i+1),hi=Math.max(...win.map(x=>x.high)),lo=Math.min(...win.map(x=>x.low));
 const tr=[];for(let j=Math.max(1,i-13);j<=i;j++){const p=bars[j-1].close,x=bars[j];tr.push(Math.max(x.high-x.low,Math.abs(x.high-p),Math.abs(x.low-p)))}
 const atr=tr.reduce((a,b)=>a+b,0)/Math.max(1,tr.length);
 const vol=[];for(let j=Math.max(1,i-19);j<=i;j++)vol.push(bars[j].close/bars[j-1].close-1);
 const mean=vol.reduce((a,b)=>a+b,0)/Math.max(1,vol.length);
 const sd=Math.sqrt(vol.reduce((a,b)=>a+(b-mean)**2,0)/Math.max(1,vol.length));
 return [ret(1),ret(4),ret(12),(e9/e21)-1,(e50/e200)-1,(cur/e200)-1,(rr-50)/50,(macd-pm)/cur,macd/cur,atr/cur,(cur-lo)/Math.max(1e-12,hi-lo),sd];
}
function validateBars(raw, intervalMs=900000){
 if(!Array.isArray(raw)||raw.length===0)return {ok:false,error:'Data candle kosong'};
 const bars=raw.map(x=>({time:Number(x.time),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)}));
 for(let i=0;i<bars.length;i++){
  const x=bars[i];
  if(![x.time,x.open,x.high,x.low,x.close].every(Number.isFinite)||x.time<=0||x.open<=0||x.close<=0||x.low<=0||x.high<=0||x.high<Math.max(x.open,x.close,x.low)||x.low>Math.min(x.open,x.close,x.high))
   return {ok:false,error:'OHLC candle tidak valid pada indeks '+i};
  if(i>0){
   const delta=x.time-bars[i-1].time;
   if(delta<=0)return {ok:false,error:'Timestamp duplikat atau tidak kronologis pada indeks '+i};
   if(delta!==intervalMs)return {ok:false,error:'Celah timeframe terdeteksi pada indeks '+i};
  }
 }
 return {ok:true,bars};
}
async function getBars(){
 const target=5000,all=[],seen=new Set();let endTime=null,pages=0;
 while(all.length<target&&pages<28){
  const p=new URLSearchParams({type:'kline',symbol:'BTCUSDT',interval:'15m',limit:'200'});if(endTime)p.set('endTime',String(endTime));
  const res=await fetch('/api/market?'+p.toString(),{cache:'no-store'});if(!res.ok)throw Error('API candle HTTP '+res.status);
  const j=await res.json();if(!j.ok||!Array.isArray(j.data))throw Error(j.error||'Format data candle salah');
  const rawPage=j.data.map(x=>({time:Number(x.time),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)})).sort((a,b)=>a.time-b.time);
  if(!rawPage.length)break;
  const checkedPage=validateBars(rawPage);if(!checkedPage.ok)throw Error('Data historis ditolak: '+checkedPage.error);
  const page=checkedPage.bars;
  for(const x of page){if(seen.has(x.time))throw Error('Timestamp candle duplikat antarhalaman');seen.add(x.time);all.push(x)}
  pages++;
  const oldest=page[0].time;if(all.length>=target||page.length<200||!Number.isFinite(oldest))break;
  // Bitunix endTime is exclusive; use the aligned open time itself for the prior page.
  endTime=oldest;
  status('Mengunduh data historis: '+Math.min(all.length,target)+' / '+target+' candle…');
 }
 if(all.length<target)throw Error('Data historis tidak lengkap: '+all.length+'/'+target+' candle valid.');
 all.sort((a,b)=>a.time-b.time);
 const checked=validateBars(all);if(!checked.ok)throw Error('Data historis ditolak: '+checked.error);
 return checked.bars.slice(-target);
}
function sigmoid(z){if(z>30)return 1;if(z< -30)return 0;return 1/(1+Math.exp(-z))}
function purgedTrainingSplit(samples, split, horizon=4){
 const testSamples=samples.slice(split);
 if(!testSamples.length)return {trainSamples:[],testSamples,purged:split,testStartIndex:null};
 const testStartIndex=testSamples[0].i;
 const candidates=samples.slice(0,split);
 const trainSamples=candidates.filter(s=>Number.isInteger(s.i)&&s.i+horizon+1<testStartIndex);
 return {trainSamples,testSamples,purged:candidates.length-trainSamples.length,testStartIndex};
}
function train(samples,horizon=4){
 const n=samples.length,dim=samples[0].x.length,boundary=Math.floor(n*.75);
 const partition=purgedTrainingSplit(samples,boundary,horizon);
 const {trainSamples,testSamples,purged}=partition,trainCount=trainSamples.length,testCount=testSamples.length;
 if(trainCount<150||testCount<50)throw Error('Data berlabel terlalu sedikit setelah purging untuk pemisahan latih/uji yang layak.');
 const mean=Array(dim).fill(0),sd=Array(dim).fill(0);
 for(const sample of trainSamples)for(let k=0;k<dim;k++)mean[k]+=sample.x[k]/trainCount;
 for(const sample of trainSamples)for(let k=0;k<dim;k++)sd[k]+=(sample.x[k]-mean[k])**2/trainCount;
 for(let k=0;k<dim;k++)sd[k]=Math.sqrt(sd[k])||1;
 const norm=x=>x.map((v,k)=>(v-mean[k])/sd[k]);
 const trainSet=trainSamples.map(s=>({x:norm(s.x),y:s.y}));
 const testSet=testSamples.map(s=>({x:norm(s.x),y:s.y}));
 let w=Array(dim).fill(0),b=0;const epochs=450,lr=.035,lambda=.001;
 for(let ep=0;ep<epochs;ep++){
  const gw=Array(dim).fill(0);let gb=0;
  for(const row of trainSet){const err=sigmoid(w.reduce((z,v,k)=>z+v*row.x[k],b))-row.y;gb+=err;for(let k=0;k<dim;k++)gw[k]+=err*row.x[k]}
  b-=lr*gb/trainSet.length;
  for(let k=0;k<dim;k++)w[k]-=lr*(gw[k]/trainSet.length+lambda*w[k]);
 }
 const probRaw=x=>sigmoid(w.reduce((z,v,k)=>z+v*norm(x)[k],b));
 const probNormalized=x=>sigmoid(w.reduce((z,v,k)=>z+v*x[k],b));
 let tp=0,tn=0,fp=0,fn=0,correct=0,loss=0;
 for(const row of testSet){const p=probNormalized(row.x),pred=p>=.5?1:0;if(pred===row.y)correct++;if(pred&&row.y)tp++;else if(pred&&!row.y)fp++;else if(!pred&&row.y)fn++;else tn++;loss+=-(row.y*Math.log(Math.max(p,1e-9))+(1-row.y)*Math.log(Math.max(1-p,1e-9)))}
 let equity=1,peak=1,maxDD=0,trades=0,wins=0,lastExitIndex=-1;const fee=.0016;
 for(let j=0;j<testSet.length;j++){
  const row=samples[boundary+j],entryIndex=row.i+1,exitIndex=row.i+5;
  if(entryIndex<=lastExitIndex)continue;
  const p=probRaw(row.x);if(p<.58&&p>.42)continue;
  const entry=barsForSimulation[entryIndex]?.open,exit=barsForSimulation[exitIndex]?.close;
  if(!(entry>0&&exit>0))continue;
  const gross=(p>=.58?exit/entry-1:entry/exit-1),net=gross-fee;
  equity*=Math.max(.01,1+net);peak=Math.max(peak,equity);maxDD=Math.max(maxDD,(peak-equity)/peak);trades++;if(net>0)wins++;lastExitIndex=exitIndex;
 }
 return {w,b,mean,sd,split:trainCount,n:trainCount+testCount,purged,accuracy:correct/testSet.length,precision:tp/(tp+fp||1),recall:tp/(tp+fn||1),balancedAccuracy:((tp/(tp+fn||1))+(tn/(tn+fp||1)))/2,logLoss:loss/testSet.length,tp,tn,fp,fn,trades,winRate:trades?wins/trades:0,netReturn:equity-1,maxDD,threshold:.58,fee};
}
let barsForSimulation=[];
async function run(){
 const btn=$('ml-train');if(!btn)return;btn.disabled=true;
 try{
  status('Mengunduh candle BTCUSDT 15m…');
  const bars=await getBars();barsForSimulation=bars;
  if(bars.length<600)throw Error('Hanya tersedia '+bars.length+' candle. Diperlukan minimal 600.');
  const samples=[],horizon=4,threshold=.0015;
  for(let i=205;i<bars.length-horizon-1;i++){
   const x=features(bars,i);if(!x)continue;
   const future=bars[i+horizon+1].close/bars[i+1].open-1;
   if(future>=threshold)samples.push({x,y:1,i});
   else if(future<=-threshold)samples.push({x,y:0,i});
  }
  if(samples.length<250)throw Error('Label arah valid hanya '+samples.length+'. Tambahkan data historis atau coba lagi nanti.');
  status('Melatih logistic regression dan menguji data kronologis yang tidak dipakai saat pelatihan…');
  const model=train(samples);
  const latest=features(bars,bars.length-1);
  if(!latest)throw Error('Fitur candle terbaru tidak tersedia.');
  const z=model.w.reduce((a,v,k)=>a+v*((latest[k]-model.mean[k])/model.sd[k]),model.b);
  const p=sigmoid(z),signal=p>=model.threshold?'BUY (simulasi)':p<=1-model.threshold?'SELL (simulasi)':'NO TRADE';
  const saved={version:1,trainedAt:new Date().toISOString(),weights:model.w,bias:model.b,mean:model.mean,sd:model.sd,threshold:model.threshold,features:12};
  try{localStorage.setItem('phantom-ml-model-v1',JSON.stringify(saved))}catch(e){}
  $('ml-samples').textContent=model.n.toLocaleString('id-ID');
  $('ml-accuracy').textContent=fmt(model.balancedAccuracy*100,1)+'%';
  $('ml-trades').textContent=model.trades+' · win '+fmt(model.winRate*100,1)+'%';
  $('ml-return').textContent=(model.netReturn>=0?'+':'')+fmt(model.netReturn*100,2)+'%';
  $('ml-drawdown').textContent=fmt(model.maxDD*100,2)+'%';
  $('ml-signal').textContent=signal+' · skor naik '+fmt(p*100,1)+'%';
  $('ml-signal').className='note '+(signal.startsWith('BUY')?'positive':signal.startsWith('SELL')?'negative':'');
  $('ml-report').textContent='Holdout kronologis dengan purging horizon label: '+model.split+' sampel latih efektif, '+model.purged+' sampel batas dibuang, '+(model.n-model.split)+' sampel uji. Balanced accuracy '+fmt(model.balancedAccuracy*100,1)+'%; precision '+fmt(model.precision*100,1)+'%; recall '+fmt(model.recall*100,1)+'%; log-loss '+fmt(model.logLoss,3)+'. Uji simulasi memakai sinyal probabilitas ≥58% atau ≤42%, entry candle berikutnya, exit 4 candle kemudian, biaya round-trip asumsi 0,16%.';
  status('Pelatihan dan pengujian selesai. Model disimpan lokal di perangkat ini. Waktu: '+new Date().toLocaleString('id-ID')+'.');
 }catch(e){status('Pelatihan gagal: '+e.message)}
 finally{btn.disabled=false}
}
function predictFromBars(raw){
 try{
  const m=JSON.parse(localStorage.getItem('phantom-ml-model-v1')||'null');
  const validArray=a=>Array.isArray(a)&&a.length===12&&a.every(Number.isFinite);
  if(!m||m.version!==1||m.features!==12||!validArray(m.weights)||!validArray(m.mean)||!validArray(m.sd)||m.sd.some(v=>v<=0)||!Number.isFinite(m.bias)||!Number.isFinite(m.threshold)||m.threshold<=0.5||m.threshold>=1||!Number.isFinite(Date.parse(m.trainedAt)))return {ready:false};
  if(!Array.isArray(raw)||raw.length<205)return {ready:false};
  const bars=raw.map(x=>({time:Number(x.time),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)}));
  if(bars.some((x,i)=>!([x.time,x.open,x.high,x.low,x.close].every(Number.isFinite)&&x.time>0&&x.open>0&&x.close>0&&x.low>0&&x.high>=Math.max(x.open,x.close,x.low)&&x.low<=Math.min(x.open,x.close,x.high))||(i>0&&(x.time<=bars[i-1].time||x.time-bars[i-1].time!==900000))))return {ready:false};
  const x=features(bars,bars.length-1);if(!x||x.length!==12||!x.every(Number.isFinite))return {ready:false};
  const z=m.weights.reduce((a,v,k)=>a+v*((x[k]-m.mean[k])/m.sd[k]),m.bias);
  if(!Number.isFinite(z))return {ready:false};
  const p=sigmoid(z);
  return {ready:true,probability:p,signal:p>=m.threshold?'BUY':p<=1-m.threshold?'SELL':'NO TRADE'};
 }catch(e){return {ready:false}}
}
window.__phantomMLRSI=rsi;
window.__phantomMLPredict=predictFromBars;
window.__phantomMLValidateBars=validateBars;
window.__phantomMLPurgedSplit=purgedTrainingSplit;
window.__phantomTrainML=run;
document.addEventListener('DOMContentLoaded',()=>{
 if(!$('ml-train'))return;
 $('ml-train').addEventListener('click',run);
 const saved=(()=>{try{return JSON.parse(localStorage.getItem('phantom-ml-model-v1')||'null')}catch(e){return null}})();
 if(saved&&saved.version===1)status('Model lokal terakhir dilatih '+new Date(saved.trainedAt).toLocaleString('id-ID')+'. Tekan Latih & Uji ML untuk memperbarui evaluasi.');
});
})();