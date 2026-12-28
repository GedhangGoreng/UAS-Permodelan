import { AggregateStats } from './types';

/** Two-tailed t_{0.025, df} critical values for 95% Confidence Interval */
const T_CRIT_95: Record<number, number> = {
  1: 12.7062,
  2: 4.3027,
  3: 3.1824,
  4: 2.7764,
  5: 2.5706,
  6: 2.4469,
  7: 2.3646,
  8: 2.306,
  9: 2.2622,
  10: 2.2281,
  15: 2.1314,
  20: 2.086,
  25: 2.0595,
  28: 2.0484,
  29: 2.0452, // Exact for N = 30 replications (df = 29)
  30: 2.0423,
  40: 2.0211,
  60: 2.0003,
  120: 1.9799,
};

export function getTCritical95(df: number): number {
  if (df <= 0) return 0;
  if (T_CRIT_95[df]) return T_CRIT_95[df];
  if (df > 120) return 1.96;
  const keys = Object.keys(T_CRIT_95)
    .map(Number)
    .sort((a, b) => a - b);
  for (let i = 0; i < keys.length - 1; i++) {
    if (df > keys[i] && df < keys[i + 1]) {
      const ratio = (df - keys[i]) / (keys[i + 1] - keys[i]);
      return (
        T_CRIT_95[keys[i]] + ratio * (T_CRIT_95[keys[i + 1]] - T_CRIT_95[keys[i]])
      );
    }
  }
  return 1.96;
}

/**
 * Standard linear interpolation percentile (identical to numpy.percentile(arr, p, method='linear')).
 */
export function percentileLinear(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo]);
}

export function computeAggregateStats(values: number[]): AggregateStats {
  const n = values.length;
  if (n === 0) {
    return { mean: 0, stdDev: 0, min: 0, max: 0, ci95HalfWidth: 0 };
  }
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1
      ? values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const tCrit = n > 1 ? getTCritical95(n - 1) : 0;
  const ci95HalfWidth = tCrit * (stdDev / Math.sqrt(n));

  return {
    mean,
    stdDev,
    min: Math.min(...values),
    max: Math.max(...values),
    ci95HalfWidth,
  };
}
