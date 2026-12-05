export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=20");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Phantom-Mode", "demo-only");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const symbol = String(req.query.symbol || "EURUSD").toUpperCase();
  const allowedSymbols = new Set(["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"]);
  if (!allowedSymbols.has(symbol)) {
    return res.status(400).json({ ok: false, error: "Symbol not allowed" });
  }
  const type = String(req.query.type || "ticker");
  const base = "https://biquote.io/api/";
  let url;
  if (type === "ticker") {
    url = base + encodeURIComponent(symbol);
  } else if (type === "kline") {
    const interval = String(req.query.interval || "15m");
    const allowedIntervals = new Set(["1m", "5m", "15m", "30m", "1h", "4h", "1d"]);
    if (!allowedIntervals.has(interval)) {
      return res.status(400).json({ ok: false, error: "Interval not allowed" });
    }
    const rawLimit = req.query.limit === undefined ? "100" : String(req.query.limit);
    if (!/^\d+$/.test(rawLimit)) {
      return res.status(400).json({ ok: false, error: "Limit must be an integer" });
    }
    const limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 10 || limit > 500) {
      return res.status(400).json({ ok: false, error: "Limit must be between 10 and 500" });
    }
    const params = new URLSearchParams({ interval, limit: String(limit) });
    url = base + encodeURIComponent(symbol) + "/ohlc?" + params.toString();
  } else {
    return res.status(400).json({ ok: false, error: "Unknown market data type" });
  }

  try {
    const upstream = await fetch(url, { headers: { Accept: "application/json" } });
    const body = await upstream.json();
    if (!upstream.ok) {
      return res.status(502).json({ ok: false, error: "Market data provider error", upstreamStatus: upstream.status });
    }
    if (type === "ticker" && (!body || body.symbol !== symbol || !Number.isFinite(Number(body.bid)) || !Number.isFinite(Number(body.ask)) || Number(body.bid) <= 0 || Number(body.ask) < Number(body.bid))) {
      return res.status(502).json({ ok: false, error: "Unexpected ticker response" });
    }
    if (type === "kline" && (!body || body.symbol !== symbol || !Array.isArray(body.bars) || body.bars.length === 0)) {
      return res.status(502).json({ ok: false, error: "Unexpected candle response" });
    }

    const fetchedAt = new Date().toISOString();
    let data = body;
    if (type === "ticker") {
      const quoteTimestamp = body.timestamp || body.time || body.lastQuoteAt;
      const parsedQuoteTime = quoteTimestamp ? Date.parse(quoteTimestamp) : NaN;
      const quoteAgeSeconds = Number.isFinite(parsedQuoteTime)
        ? Math.max(0, Math.floor((Date.now() - parsedQuoteTime) / 1000))
        : null;
      data = {
        ...body,
        quoteAgeSeconds: quoteAgeSeconds === null
          ? (Number.isFinite(Number(body.quoteAgeSeconds)) ? Number(body.quoteAgeSeconds) : null)
          : quoteAgeSeconds,
        stale: body.stale === true || (quoteAgeSeconds !== null && quoteAgeSeconds > 300),
        quoteTimestampValid: Number.isFinite(parsedQuoteTime)
      };
    }

    return res.status(200).json({
      ok: true,
      source: "biquote / MT5 feed (indicative, not broker execution price)",
      type,
      symbol,
      data,
      fetchedAt
    });
  } catch (error) {
    return res.status(502).json({ ok: false, error: "Could not reach public market data provider" });
  }
}
