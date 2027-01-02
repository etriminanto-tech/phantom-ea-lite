import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../api/market.js", import.meta.url), "utf8");
const { default: handler } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));

function response() {
  return {
    code: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
}
const goodCandle = { time: 1798892100000, open: "100", high: "110", low: "90", close: "105" };
async function call(query, upstreamBody = { code: 0, data: [goodCandle] }) {
  const previousFetch = globalThis.fetch;
  let requested = false;
  globalThis.fetch = async () => {
    requested = true;
    return { ok: true, status: 200, json: async () => upstreamBody };
  };
  try {
    const res = response();
    await handler({ method: "GET", query }, res);
    return { res, requested };
  } finally {
    globalThis.fetch = previousFetch;
  }
}

for (const limit of ["10abc", "10.5", "-1", "9", "201", "9007199254740992"]) {
  test(`rejects invalid limit ${limit}`, async () => {
    const { res, requested } = await call({ type: "kline", limit });
    assert.equal(res.code, 400);
    assert.equal(requested, false);
  });
}
test("accepts the lower and upper limit bounds", async () => {
  for (const limit of ["10", "200"]) {
    const { res, requested } = await call({ type: "kline", limit });
    assert.equal(res.code, 200);
    assert.equal(requested, true);
  }
});
test("rejects malformed endTime before upstream request", async () => {
  const { res, requested } = await call({ type: "kline", endTime: "123abc" });
  assert.equal(res.code, 400);
  assert.equal(requested, false);
});
test("rejects empty candle arrays", async () => {
  const { res } = await call({ type: "kline", limit: "10" }, { code: 0, data: [] });
  assert.equal(res.code, 502);
});
test("rejects inconsistent OHLC candles", async () => {
  const invalid = { ...goodCandle, high: "99" };
  const { res } = await call({ type: "kline", limit: "10" }, { code: 0, data: [invalid] });
  assert.equal(res.code, 502);
});
test("accepts valid candle data", async () => {
  const { res } = await call({ type: "kline", limit: "10" });
  assert.equal(res.code, 200);
  assert.equal(res.body.data.length, 1);
});
