export const METRICS = ['sleep','water','protein','veggies','carbs','sugar','oily','exercise','steps'];
export const MAX_DAILY_SCORE = 10;

export function calculateScore(log, hardestMetric) {
  if (hardestMetric != null && !METRICS.includes(hardestMetric)) {
    throw new Error(`Unknown hardestMetric: ${hardestMetric}`);
  }
  return METRICS.reduce((total, metric) => {
    if (!log[metric]) return total;
    return total + (metric === hardestMetric ? 2 : 1);
  }, 0);
}

// Both args are 'YYYY-MM-DD' strings. Returns the 1-based day number,
// clamped to the 1..21 range for display.
export function dayNumber(startDate, today) {
  const start = Date.parse(startDate + 'T00:00:00Z');
  const now = Date.parse(today + 'T00:00:00Z');
  const diffDays = Math.floor((now - start) / 86400000);
  const day = diffDays + 1;
  return Math.min(21, Math.max(1, day));
}
