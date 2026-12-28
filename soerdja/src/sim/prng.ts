import type { SummaryStatMetric } from './types';

/**
 * Deterministic Seeded PRNG: Mulberry32.
 * Menjamin hasil 100% reproducible untuk setiap seed (42 s.d. 71).
 */
export class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    // Pastikan integer 32-bit tak bertanda
    this.state = (seed | 0) >>> 0;
  }

  /**
   * Menghasilkan angka acak Uniform pada interval terbuka (0, 1)
   * Menghindari tepat 0 atau 1 agar Math.log(1 - u) dan Box-Muller tidak menghasilkan Infinity/NaN.
   */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const raw = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    if (raw <= 1e-12) return 1e-12;
    if (raw >= 1 - 1e-12) return 1 - 1e-12;
    return raw;
  }
}

/**
 * Inter-Arrival Time (IAT): 5.0 + Exponential(mean = 5.6415) detik.
 * Rata-rata teoritis ~ 10.6415 detik.
 */
export function sampleIAT(rng: Mulberry32, shift = 5.0, expMean = 5.6415): number {
  const u = rng.next();
  return shift + -expMean * Math.log(1 - u);
}

/**
 * Service Time: Lognormal(mu = 3.0356, sigma = 0.4955, shift = 0) detik.
 * Rata-rata teoritis = exp(3.0356 + 0.4955^2 / 2) ~ 23.532 detik.
 * Menggunakan Box-Muller Transform untuk menghasilkan z ~ N(0, 1).
 */
export function sampleLognormalService(
  rng: Mulberry32,
  mu = 3.0356,
  sigma = 0.4955
): number {
  const u1 = rng.next();
  const u2 = rng.next();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return Math.exp(mu + sigma * z);
}

/**
 * Persentil dengan interpolasi linear standar, identik dengan numpy.percentile(arr, p).
 */
export function percentileLinear(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];

  const clampedP = Math.max(0, Math.min(100, p));
  const idx = (clampedP / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Nilai kritis Student's t untuk alpha = 0.05 (two-tailed, 95% CI) berdasarkan df = n - 1.
 */
export function tCritical95(df: number): number {
  const table: Record<number, number> = {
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
    11: 2.201,
    12: 2.1788,
    13: 2.1604,
    14: 2.1448,
    15: 2.1314,
    16: 2.1199,
    17: 2.1098,
    18: 2.1009,
    19: 2.093,
    20: 2.086,
    21: 2.0796,
    22: 2.0739,
    23: 2.0687,
    24: 2.0639,
    25: 2.0595,
    26: 2.0555,
    27: 2.0518,
    28: 2.0484,
    29: 2.04523, // tepat untuk N = 30 replikasi
    30: 2.04227,
  };
  if (df <= 0) return 0;
  if (table[df] !== undefined) return table[df];
  // Aproksimasi Cornish-Fisher untuk df > 30
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * df);
}

/**
 * Hitung ringkasan statistik (Mean, Sample Std Dev, Min, Max, 95% CI).
 */
export function computeSummaryStat(
  label: string,
  unit: string,
  values: number[]
): SummaryStatMetric {
  const n = values.length;
  if (n === 0) {
    return {
      label,
      unit,
      mean: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      ci95HalfWidth: 0,
      ci95Lower: 0,
      ci95Upper: 0,
    };
  }

  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (let i = 0; i < n; i++) {
    const v = values[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / n;

  let sqDiffSum = 0;
  for (let i = 0; i < n; i++) {
    const d = values[i] - mean;
    sqDiffSum += d * d;
  }
  const stdDev = n > 1 ? Math.sqrt(sqDiffSum / (n - 1)) : 0;
  const tCrit = n > 1 ? tCritical95(n - 1) : 0;
  const halfWidth = n > 1 ? tCrit * (stdDev / Math.sqrt(n)) : 0;

  return {
    label,
    unit,
    mean,
    stdDev,
    min,
    max,
    ci95HalfWidth: halfWidth,
    ci95Lower: mean - halfWidth,
    ci95Upper: mean + halfWidth,
  };
}
