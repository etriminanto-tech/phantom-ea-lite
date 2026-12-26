const INTERVAL_MS = Object.freeze({
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "4h": 4 * 60 * 60 * 1000
});

export function intervalMilliseconds(interval) {
  const value = INTERVAL_MS[interval];
  if (!value) throw new Error(`Unsupported candle interval: ${interval}`);
  return value;
}

function validateCandle(candle) {
  if (!candle || typeof candle !== "object") throw new Error("Invalid OHLC candle");
  const { time, open, high, low, close } = candle;
  if (![time, open, high, low, close].every(Number.isFinite) || time <= 0) {
    throw new Error("Invalid candle timestamp or non-finite OHLC value");
  }
  if (open <= 0 || high <= 0 || low <= 0 || close <= 0 ||
      high < Math.max(open, close, low) ||
      low > Math.min(open, close, high)) {
    throw new Error(`Invalid OHLC candle bounds at ${time}: open=${open}, high=${high}, low=${low}, close=${close}`);
  }
}

export function validateCandlePage(candles, interval) {
  intervalMilliseconds(interval);
  if (!Array.isArray(candles)) throw new Error("Candle page must be an array");
  const seen = new Set();
  for (const candle of candles) {
    validateCandle(candle);
    if (seen.has(candle.time)) throw new Error(`Duplicate candle timestamp: ${candle.time}`);
    seen.add(candle.time);
  }
  return true;
}

export function validateCandleSeries(candles, interval) {
  const step = intervalMilliseconds(interval);
  if (!Array.isArray(candles) || candles.length < 2) {
    throw new Error("Insufficient candle history");
  }
  const seen = new Set();
  let previous = null;
  for (const candle of candles) {
    validateCandle(candle);
    if (seen.has(candle.time)) throw new Error(`Duplicate candle timestamp: ${candle.time}`);
    if (previous !== null) {
      if (candle.time <= previous) throw new Error("Candle series is not strictly chronological");
      if (candle.time - previous !== step) throw new Error("Candle series contains a timeframe gap");
    }
    seen.add(candle.time);
    previous = candle.time;
  }
  return true;
}
