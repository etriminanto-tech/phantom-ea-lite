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
    if (type === "kline") {
      const seenTimes = new Set();
      const validBars = [];
      let rejectedBars = 0;
      let duplicateBars = 0;
      let openBars = 0;
      let futureBars = 0;
      let unknownStatusBars = 0;
      for (const bar of body.bars) {
        if (!bar || typeof bar !== "object") {
          rejectedBars++;
          continue;
        }
        const time = Date.parse(bar.openTime);
        const open = Number(bar.open);
        const high = Number(bar.high);
        const low = Number(bar.low);
        const close = Number(bar.close);
        const valid = Number.isFinite(time) &&
          [open, high, low, close].every(Number.isFinite) &&
          open > 0 && high > 0 && low > 0 && close > 0 &&
          high >= Math.max(open, close, low) &&
          low <= Math.min(open, close, high);
        if (!valid) {
          rejectedBars++;
          continue;
        }
        if (time > Date.now() + 60000) {
          futureBars++;
          continue;
        }
        // Fail closed: never infer that a candle is closed when the provider
        // omits or corrupts its open/closed flag.
        if (typeof bar.isOpen !== "boolean") {
          unknownStatusBars++;
          continue;
        }
        if (bar.isOpen) {
          openBars++;
          continue;
        }
        if (seenTimes.has(time)) {
          duplicateBars++;
          continue;
        }
        seenTimes.add(time);
        validBars.push(bar);
      }
      if (validBars.length === 0) {
        return res.status(502).json({ ok: false, error: "No candles with valid OHLC and explicit closed status received" });
      }
      data = {
        ...body,
        bars: validBars,
        quality: {
          received: body.bars.length,
          accepted: validBars.length,
          rejected: rejectedBars,
          duplicates: duplicateBars,
          openBars,
          futureBars,
          unknownStatusBars
        }
      };
    }
    if (type === "ticker") {
      const quoteTimestamp = body.timestamp || body.time || body.lastQuoteAt;
      const parsedQuoteTime = quoteTimestamp ? Date.parse(quoteTimestamp) : NaN;
      const timestampValid = Number.isFinite(parsedQuoteTime);
      const providerAge = Number(body.quoteAgeSeconds);
      const providerAgeValid = body.quoteAgeSeconds !== undefined &&
        body.quoteAgeSeconds !== null && Number.isFinite(providerAge) && providerAge >= 0;
      const futureTimestamp = timestampValid && parsedQuoteTime > Date.now() + 60000;
      const quoteAgeSeconds = timestampValid
        ? (futureTimestamp ? null : Math.floor((Date.now() - parsedQuoteTime) / 1000))
        : (providerAgeValid ? Math.floor(providerAge) : null);
      const freshnessUnknown = quoteAgeSeconds === null;
      const marketClosed = String(body.marketState || "").toLowerCase() === "closed";
      data = {
        ...body,
        quoteAgeSeconds,
        stale: body.stale === true || freshnessUnknown || futureTimestamp ||
          marketClosed || quoteAgeSeconds > 300,
        quoteTimestampValid: timestampValid && !futureTimestamp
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
