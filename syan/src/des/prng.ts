/**
 * Deterministic Mulberry32 PRNG for exact reproducibility across seeds 42..71.
 */
export class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns U ~ Uniform(0, 1) strictly inside (0, 1) to avoid log(0) */
  nextUniformOpen(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    if (u <= 1e-12) return 1e-12;
    if (u >= 1 - 1e-12) return 1 - 1e-12;
    return u;
  }

  /** Box-Muller Transform generating Z ~ N(0, 1) */
  nextStandardNormal(): number {
    const u1 = this.nextUniformOpen();
    const u2 = this.nextUniformOpen();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }
}

export const IAT_SHIFT_SEC = 5.0;
export const IAT_EXP_MEAN_SEC = 5.6415;

export const SERVICE_LOGNORMAL_MU = 3.0356;
export const SERVICE_LOGNORMAL_SIGMA = 0.4955;

export function sampleInterArrivalSeconds(rng: Mulberry32): number {
  const u = rng.nextUniformOpen();
  return IAT_SHIFT_SEC + -IAT_EXP_MEAN_SEC * Math.log(1 - u);
}

export function sampleServiceTimeSeconds(rng: Mulberry32): number {
  const z = rng.nextStandardNormal();
  return Math.exp(SERVICE_LOGNORMAL_MU + SERVICE_LOGNORMAL_SIGMA * z);
}
