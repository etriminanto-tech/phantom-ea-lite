import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const source = fs.readFileSync(new URL("../ml-engine.js", import.meta.url), "utf8");
const model = {
  version: 1, features: 12, weights: Array(12).fill(0),
  mean: Array(12).fill(0), sd: Array(12).fill(1),
  bias: 0, threshold: 0.58, trainedAt: new Date().toISOString()
};
const document = { getElementById: () => null, addEventListener: () => {} };
let storedModel = model;
const window = {};
const context = {
  window, document, console, Date, Math, Number, Array, Object, Set, JSON,
  localStorage: { getItem: () => JSON.stringify(storedModel) }
};
vm.runInNewContext(source, context, { timeout: 3000 });
const predict = window.__phantomMLPredict;
assert.equal(typeof predict, "function", "ML predictor is exposed");

const bars = Array.from({ length: 210 }, (_, i) => {
  const open = 100 + i * 0.05;
  const close = open + 0.02;
  return { time: 1_700_000_000_000 + i * 900_000, open, high: close + 0.1, low: open - 0.1, close };
});
assert.equal(predict(bars).ready, true, "valid chronological candles are accepted");
assert.equal(predict([...bars].reverse()).ready, false, "out-of-order candles are rejected");
const duplicate = bars.map(x => ({ ...x }));
duplicate[100].time = duplicate[99].time;
assert.equal(predict(duplicate).ready, false, "duplicate timestamps are rejected");
const malformed = bars.map(x => ({ ...x }));
malformed[100].low = malformed[100].high + 1;
assert.equal(predict(malformed).ready, false, "invalid OHLC candles are rejected");
assert.equal(predict(bars.slice(0, 204)).ready, false, "insufficient candle history is rejected");
const invalidModels = [
  { ...model, weights: Array(11).fill(0) },
  { ...model, mean: Array(11).fill(0) },
  { ...model, sd: [...model.sd.slice(0, 11), 0] },
  { ...model, threshold: 1 },
  { ...model, trainedAt: "not-a-date" }
];
for (const badModel of invalidModels) {
  storedModel = badModel;
  assert.equal(predict(bars).ready, false, "corrupt model metadata is rejected");
}
storedModel = model;
console.log("ML inference validation: 10/10 passed (5 candle cases + 5 corrupt-model cases)");
