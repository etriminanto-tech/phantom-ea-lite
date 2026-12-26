export function rsi(values, period = 14) {
  const out = Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    gains += Math.max(0, delta);
    losses += Math.max(0, -delta);
  }
  let averageGain = gains / period;
  let averageLoss = losses / period;
  const value = () => averageGain === 0 && averageLoss === 0
    ? 50
    : averageLoss === 0
      ? 100
      : averageGain === 0
        ? 0
        : 100 - 100 / (1 + averageGain / averageLoss);
  out[period] = value();
  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    averageGain = (averageGain * (period - 1) + Math.max(0, delta)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(0, -delta)) / period;
    out[i] = value();
  }
  return out;
}
