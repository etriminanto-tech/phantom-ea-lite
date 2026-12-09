export function rsi(values, period = 14) {
  const out = Array(values.length).fill(null);
  if (!Number.isInteger(period) || period < 1 || values.length <= period) return out;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    if (!Number.isFinite(delta)) return out;
    gains += Math.max(0, delta);
    losses += Math.max(0, -delta);
  }
  let avgGain = gains / period, avgLoss = losses / period;
  const value = () => avgLoss === 0
    ? (avgGain === 0 ? 50 : 100)
    : 100 - 100 / (1 + avgGain / avgLoss);
  out[period] = value();
  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    if (!Number.isFinite(delta)) return out;
    avgGain = (avgGain * (period - 1) + Math.max(0, delta)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -delta)) / period;
    out[i] = value();
  }
  return out;
}

const INTERVAL_MS = Object.freeze({
  "1m": 60_000, "5m": 300_000, "15m": 900_000,
  "30m": 1_800_000, "1h": 3_600_000, "4h": 14_400_000,
  "1d": 86_400_000
});

export function isCandleClosed(candle, interval, now = Date.now()) {
  const duration = INTERVAL_MS[interval];
  return Boolean(duration && Number.isFinite(candle?.time) &&
    Number.isFinite(now) && candle.time + duration <= now);
}
