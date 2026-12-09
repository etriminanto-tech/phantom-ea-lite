import test from "node:test";
import assert from "node:assert/strict";
import { rsi } from "./indicators.mjs";

test("RSI is neutral for a flat series", () => {
  assert.deepEqual(rsi(Array(20).fill(100)).slice(14), Array(6).fill(50));
});
test("RSI is 100 for a strictly rising series", () => {
  assert.deepEqual(rsi(Array.from({length:20}, (_,i)=>100+i)).slice(14), Array(6).fill(100));
});
test("RSI is 0 for a strictly falling series", () => {
  assert.deepEqual(rsi(Array.from({length:20}, (_,i)=>120-i)).slice(14), Array(6).fill(0));
});
test("RSI stays in [0,100] for mixed prices", () => {
  const values = rsi([10,11,10,12,11,13,12,14,13,12,14,15,14,16,15,17,16,18,17,19]);
  for (const x of values.slice(14)) assert.ok(Number.isFinite(x) && x >= 0 && x <= 100);
});
test("RSI returns null warm-up values for insufficient history", () => {
  assert.deepEqual(rsi([1,2,3], 14), [null,null,null]);
});
