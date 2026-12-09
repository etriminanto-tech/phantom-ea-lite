import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";

const source = readFileSync(new URL("../api/market.js", import.meta.url), "utf8")
  .replace("export default async function handler", "globalThis.handler = async function handler");
let upstreamCalls = 0;
const context = {
  URLSearchParams, Number, String, Set, Date, Math,
  fetch: async () => {
    upstreamCalls++;
    return { ok: true, status: 200, json: async () => ({ code: 0, data: [] }) };
  }
};
runInNewContext(source, context);
const handler = context.handler;

async function request(query = {}, method = "GET") {
  const headers = {};
  const response = { statusCode: 200, body: null, setHeader(k, v) { headers[k] = v; }, status(n) { this.statusCode = n; return this; }, json(v) { this.body = v; return this; } };
  await handler({ method, query }, response);
  return response;
}

for (const value of ["12abc", "10.5", "-10", ""]) {
  const r = await request({ type: "kline", limit: value });
  assert.equal(r.statusCode, 400, "reject malformed limit: " + JSON.stringify(value));
}
for (const value of ["5", "201", "9007199254740992"]) {
  const r = await request({ type: "kline", limit: value });
  assert.equal(r.statusCode, 400, "reject out-of-range limit: " + value);
}
for (const value of ["123abc", "-1", "1.5", "9007199254740992"]) {
  const r = await request({ type: "kline", limit: "20", endTime: value });
  assert.equal(r.statusCode, 400, "reject malformed endTime: " + value);
}
assert.equal((await request({ type: "kline", limit: "20" })).statusCode, 200);
assert.equal((await request({ type: "kline", limit: "100" })).statusCode, 200);
assert.equal((await request({ type: "kline", limit: "20" }, "POST")).statusCode, 405);
assert.equal(upstreamCalls, 2, "upstream is called only for valid GET requests");
console.log("Market API validation tests passed.");
