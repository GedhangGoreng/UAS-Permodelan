import { StatSummary } from './types';

/**
 * Mulberry32 Deterministic 32-bit PRNG
 */
export class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 1;
  }

  /** Uniform float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float strictly in (0, 1) for log() safety */
  nextOpen(): number {
    let u = this.next();
    while (u <= 1e-12 || u >= 1 - 1e-12) {
      u = this.next();
    }
    return u;
  }

  /**
   * Inter-Arrival Time (detik):
   * 5.0 + Exponential(mean = 5.6415)
   * Rumus: 5.0 + (-5.6415 * Math.log(1 - u))
   */
  sampleIAT(): number {
    const u = this.nextOpen();
    return 5.0 + (-5.6415 * Math.log(1 - u));
  }

  /**
   * Service Time Dasar (detik):
   * Lognormal(mu = 3.0356, sigma = 0.4955, shift = 0)
   * Rumus: Math.exp(3.0356 + 0.4955 * z), z ~ N(0, 1) via Box-Muller Transform
   */
  sampleBaseServiceTime(): number {
    const u1 = this.nextOpen();
    const u2 = this.nextOpen();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return Math.exp(3.0356 + 0.4955 * z);
  }
}

/**
 * Hitung persentil ke-p (mis. 95) menggunakan interpolasi linear standar (type=7)
 */
export function computePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeMax(values: number[]): number {
  if (values.length === 0) return 0;
  let m = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i] > m) m = values[i];
  }
  return m;
}

/**
 * Student's t two-tailed critical value for alpha = 0.05 (95% CI).
 * For N = 30 replications, df = 29 -> t = 2.04523
 */
export function getTCritical95(df: number): number {
  const table: Record<number, number> = {
    1: 12.7062, 2: 4.3027, 3: 3.1824, 4: 2.7764, 5: 2.5706,
    6: 2.4469, 7: 2.3646, 8: 2.3060, 9: 2.2622, 10: 2.2281,
    11: 2.2010, 12: 2.1788, 13: 2.1604, 14: 2.1448, 15: 2.1314,
    16: 2.1199, 17: 2.1098, 18: 2.1009, 19: 2.0930, 20: 2.0860,
    21: 2.0796, 22: 2.0739, 23: 2.0687, 24: 2.0639, 25: 2.0595,
    26: 2.0555, 27: 2.0518, 28: 2.0484, 29: 2.0452, 30: 2.0423,
  };
  if (df <= 0) return 0;
  if (df <= 30) return table[df];
  return 1.96;
}

export function computeStatSummary(values: number[]): StatSummary {
  const n = values.length;
  if (n === 0) {
    return { mean: 0, stdDev: 0, min: 0, max: 0, ci95Half: 0, ci95Low: 0, ci95High: 0 };
  }
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / n;
  if (n === 1) {
    return { mean, stdDev: 0, min, max, ci95Half: 0, ci95Low: mean, ci95High: mean };
  }
  let sq = 0;
  for (const v of values) {
    const d = v - mean;
    sq += d * d;
  }
  const stdDev = Math.sqrt(sq / (n - 1));
  const tCrit = getTCritical95(n - 1);
  const ci95Half = tCrit * (stdDev / Math.sqrt(n));
  return {
    mean,
    stdDev,
    min,
    max,
    ci95Half,
    ci95Low: mean - ci95Half,
    ci95High: mean + ci95Half,
  };
}
