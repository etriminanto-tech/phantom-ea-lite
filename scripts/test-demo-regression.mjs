import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { validateCandlePage, validateCandleSeries } from "./candle-integrity.mjs";
import { rsi as backtestRsi } from "./indicators.mjs";

// Exercise the actual API handler without contacting a broker.
const apiSource=fs.readFileSync(new URL("../api/market.js",import.meta.url),"utf8").replace("export default async function handler","module.exports = async function handler");
let fetchCalls=0;
let upstreamData=[];
const apiContext={module:{exports:null},URLSearchParams,Date,Number,String,Math,Set,fetch:async()=>{fetchCalls++;return {ok:true,status:200,json:async()=>({code:0,data:upstreamData})}}};
vm.runInNewContext(apiSource,apiContext,{timeout:3000});
const handler=apiContext.module.exports;
async function request(query,method="GET"){
 const headers={};let status=0,body;
 const res={setHeader:(k,v)=>headers[k]=v,status(n){status=n;return this},json(v){body=v;return v}};
 await handler({method,query},res);
 return {status,body,headers};
}
for(const value of ["10abc","10.5","-1","9","201","1e2",""]) {
 if(value==="") continue;
 const before=fetchCalls, r=await request({type:"kline",limit:value});
 assert.equal(r.status,400,"invalid limit rejected: "+value);
 assert.equal(fetchCalls,before,"invalid limit must not call upstream");
}
for(const value of ["123abc","1.5","-10","9007199254740992"]) {
 const before=fetchCalls, r=await request({type:"kline",limit:"100",endTime:value});
 assert.equal(r.status,400,"invalid endTime rejected: "+value);
 assert.equal(fetchCalls,before,"invalid endTime must not call upstream");
}
assert.equal((await request({type:"kline",limit:"10"})).status,200);
assert.equal((await request({type:"kline",limit:"200",endTime:"1700000000000"})).status,200);
assert.equal((await request({type:"kline",limit:"10"},"POST")).status,405);
const validUpstreamCandle={time:1700000000000,open:"100",high:"105",low:"98",close:"103"};
upstreamData=[validUpstreamCandle];
assert.equal((await request({type:"kline",limit:"10"})).status,200,"valid upstream candle accepted");
for (const malformed of [
 {...validUpstreamCandle,high:"99"},
 {...validUpstreamCandle,low:"104"},
 {...validUpstreamCandle,open:"NaN"},
 {...validUpstreamCandle,time:"not-a-time"},
 {...validUpstreamCandle,close:"0"},
 null
]) {
 upstreamData=[malformed];
 assert.equal((await request({type:"kline",limit:"10"})).status,502,"malformed upstream candle rejected");
}
upstreamData={unexpected:"shape"};
assert.equal((await request({type:"kline",limit:"10"})).status,502,"non-array upstream payload rejected");
console.log("Market API validation: input guards and upstream OHLC validation passed.");

// Exercise the actual browser ML predictor with a valid synthetic model and candles.
const mlSource=fs.readFileSync(new URL("../ml-engine.js",import.meta.url),"utf8");
const model={version:1,features:12,weights:Array(12).fill(0),mean:Array(12).fill(0),sd:Array(12).fill(1),bias:0,threshold:.58,trainedAt:new Date().toISOString()};
let stored=model;
const window={};
const document={getElementById:()=>null,addEventListener:()=>{}};
const mlContext={window,document,Date,Math,Number,Array,Object,Set,JSON,localStorage:{getItem:()=>JSON.stringify(stored)}};
vm.runInNewContext(mlSource,mlContext,{timeout:3000});
const predict=window.__phantomMLPredict;
const rsi=window.__phantomMLRSI;
assert.equal(rsi(Array(20).fill(100)),50,"flat market RSI is neutral");
assert.equal(rsi(Array.from({length:20},(_,i)=>100+i)),100,"rising-only RSI is 100");
assert.equal(rsi(Array.from({length:20},(_,i)=>120-i)),0,"falling-only RSI is 0");
const bars=Array.from({length:210},(_,i)=>{const open=100+i*.05,close=open+.02;return {time:1700000000000+i*900000,open,high:close+.1,low:open-.1,close}});
const validateBars=window.__phantomMLValidateBars;
assert.equal(validateBars(bars).ok,true);
const gapBars=bars.map(x=>({...x}));gapBars[100].time+=900000;assert.equal(validateBars(gapBars).ok,false);
const duplicateBars=bars.map(x=>({...x}));duplicateBars[100].time=duplicateBars[99].time;assert.equal(validateBars(duplicateBars).ok,false);
const invalidOhlc=bars.map(x=>({...x}));invalidOhlc[100].low=invalidOhlc[100].high+1;assert.equal(validateBars(invalidOhlc).ok,false);
assert.equal(validateBars(bars.slice(1)).ok,true);
assert.equal(predict(bars).ready,true);
stored={...model,weights:[100,...Array(11).fill(0)]};
const baseLatestPrediction=predict(bars);
const changedLatestBars=bars.map(x=>({...x}));
changedLatestBars[changedLatestBars.length-1].close=changedLatestBars[changedLatestBars.length-2].close*1.1;
changedLatestBars[changedLatestBars.length-1].high=Math.max(changedLatestBars[changedLatestBars.length-1].high,changedLatestBars[changedLatestBars.length-1].close);
const changedLatestPrediction=predict(changedLatestBars);
assert.notEqual(changedLatestPrediction.probability,baseLatestPrediction.probability,"ML inference must use the newest closed candle");
stored=model;
assert.equal(predict([...bars].reverse()).ready,false);
const predictorGap=bars.map(x=>({...x}));predictorGap[100].time+=900000;assert.equal(predict(predictorGap).ready,false);
const dup=bars.map(x=>({...x}));dup[100].time=dup[99].time;assert.equal(predict(dup).ready,false);
const bad=bars.map(x=>({...x}));bad[100].low=bad[100].high+1;assert.equal(predict(bad).ready,false);
assert.equal(predict(bars.slice(0,204)).ready,false);
for(const invalid of [
 {...model,weights:Array(11).fill(0)},
 {...model,mean:Array(11).fill(0)},
 {...model,sd:[...model.sd.slice(0,11),0]},
 {...model,threshold:1},
 {...model,trainedAt:"not-a-date"}
]){stored=invalid;assert.equal(predict(bars).ready,false)}
stored=model;
console.log("ML inference and candle integrity guards: 17 assertions passed.");

const splitFn=window.__phantomMLPurgedSplit;
const samples=Array.from({length:20},(_,i)=>({i:i*2,x:[i],y:i%2}));
const part=splitFn(samples,15,4);
assert.equal(part.testSamples.length,5);
assert.equal(part.testStartIndex,30);
assert.equal(part.trainSamples.every(s=>s.i+5<30),true);
assert.equal(part.purged,2);
assert.equal(part.trainSamples.length,13);
assert.equal(splitFn(samples,20,4).trainSamples.length,0);
console.log("ML chronological label purging: 6 assertions passed.");


// Exercise strict historical candle integrity guards without network access.
const interval = "15m";
const step = 900000;
const validSeries = Array.from({length:5},(_,i)=>({
 time:1700000000000+i*step,open:100+i,high:102+i,low:99+i,close:101+i
}));
assert.equal(validateCandlePage(validSeries,interval),true);
assert.equal(validateCandleSeries(validSeries,interval),true);
assert.throws(()=>validateCandlePage([...validSeries,{...validSeries[2]}],interval),/duplicate/i);
assert.throws(()=>validateCandlePage([{...validSeries[0],high:98}],interval),/OHLC/i);
// Regression for the exact malformed upstream candle observed in the first historical audit.
assert.throws(()=>validateCandlePage([{time:1797316200000,open:44054.8,high:44196.2,low:44057,close:44087.9}],"5m"),/OHLC/i);
// Regression for the second distinct malformed candle found after pagination was fixed.
assert.throws(()=>validateCandlePage([{time:1797423000000,open:44001.9,high:44083,low:44002,close:44046.9}],"5m"),/OHLC/i);
// Regression for the third malformed upstream candle observed by the latest audit.
assert.throws(()=>validateCandlePage([{time:1797461700000,open:43879,high:44016,low:43879.2,close:43895.8}],"5m"),/OHLC/i);
// Regression for the fourth malformed upstream candle observed on 2026-12-17.
assert.throws(()=>validateCandlePage([{time:1797502800000,open:45229.6,high:45228.2,low:45164.6,close:45171.2}],"5m"),/OHLC/i);
assert.throws(()=>validateCandlePage([{...validSeries[0],time:0}],interval),/timestamp/i);
assert.throws(()=>validateCandleSeries([validSeries[0],{...validSeries[1],time:validSeries[1].time+step}],interval),/gap/i);
assert.throws(()=>validateCandleSeries([validSeries[0],validSeries[0]],interval),/duplicate/i);
assert.throws(()=>validateCandleSeries([...validSeries].reverse(),interval),/chronological/i);
// Regression for the fifth malformed historical candle observed in audit run #64 on 2026-12-18.
assert.throws(()=>validateCandlePage([{time:1797542700000,open:45910.8,high:45995.6,low:45912.6,close:45987}],"5m"),/OHLC/i);
// Regression for the two additional malformed Bitunix BTCUSDT 5m candles captured in audit run #67 on 2026-12-18.
assert.throws(()=>validateCandlePage([{time:1797590400000,open:44340,high:44487,low:44342.7,close:44477}],"5m"),/OHLC/i);
assert.throws(()=>validateCandlePage([{time:1797561000000,open:44682.6,high:44680.5,low:44377.3,close:44499.9}],"5m"),/OHLC/i);
// Regression for the third malformed candle captured in the 2026-12-18 audit #68 raw response.
assert.throws(()=>validateCandlePage([{time:1797612900000,open:45642.4,high:45630.2,low:45433.3,close:45449.2}],"5m"),/OHLC/i);
console.log("Backtest candle integrity: 16 assertions passed.");

// Backtest RSI must use the same neutral flat-market semantics as ML.
const flatRsi = backtestRsi(Array(20).fill(100));
assert.equal(flatRsi.at(-1), 50, "backtest RSI is neutral for a flat market");
assert.equal(backtestRsi(Array.from({length:20},(_,i)=>100+i)).at(-1), 100, "backtest RSI is 100 for gains only");
assert.equal(backtestRsi(Array.from({length:20},(_,i)=>120-i)).at(-1), 0, "backtest RSI is 0 for losses only");
console.log("Backtest RSI flat/rising/falling regression: 3 assertions passed.");
