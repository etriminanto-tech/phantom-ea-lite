export function chronologicalSplit(length,{train=0.6,validation=0.2,holdout=0.2,minPerSegment=1}={}) {
  if (!Number.isSafeInteger(length) || length <= 0) throw new Error("Invalid series length");
  if (![train,validation,holdout].every(Number.isFinite) ||
      train <= 0 || validation <= 0 || holdout <= 0 ||
      Math.abs(train+validation+holdout-1)>1e-9) {
    throw new Error("Split fractions must be positive and sum to 1");
  }
  if (!Number.isSafeInteger(minPerSegment) || minPerSegment < 1) throw new Error("Invalid minimum segment size");
  const trainEnd=Math.floor(length*train)-1;
  const validationEnd=Math.floor(length*(train+validation))-1;
  const result={
    train:{start:0,end:trainEnd},
    validation:{start:trainEnd+1,end:validationEnd},
    holdout:{start:validationEnd+1,end:length-1}
  };
  for (const [name,range] of Object.entries(result)) {
    if (range.end-range.start+1<minPerSegment) throw new Error(`Insufficient ${name} segment`);
  }
  if (!(result.train.end<result.validation.start &&
        result.validation.end<result.holdout.start &&
        result.holdout.end===length-1)) throw new Error("Chronological split overlaps or omits data");
  return result;
}
