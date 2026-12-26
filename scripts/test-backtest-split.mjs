import assert from "node:assert/strict";
import { chronologicalSplit } from "./backtest-split.mjs";

const split=chronologicalSplit(5000,{train:0.6,validation:0.2,holdout:0.2,minPerSegment:300});
assert.deepEqual(split,{train:{start:0,end:2999},validation:{start:3000,end:3999},holdout:{start:4000,end:4999}});
assert.equal(split.train.end+1,split.validation.start);
assert.equal(split.validation.end+1,split.holdout.start);
assert.equal(split.holdout.end,4999);
assert.throws(()=>chronologicalSplit(10,{train:0.6,validation:0.2,holdout:0.3}),/sum to 1/);
assert.throws(()=>chronologicalSplit(10,{train:0.6,validation:0.2,holdout:0.2,minPerSegment:4}),/Insufficient/);
assert.throws(()=>chronologicalSplit(0),/Invalid series length/);
assert.throws(()=>chronologicalSplit(10,{train:0,validation:0.5,holdout:0.5}),/positive/);
console.log("Backtest split tests passed: 7 assertions");
