export type PresetMode = 'pindah_gate' | 'baseline' | 'custom';

export interface SimulationConfig {
  seed: number;
  durationSeconds: number; // default: 3000 (50 menit)
  bufferLurus: number; // default: 13 (Pindah Gate), baseline: 9
  numGates: 2; // Gate 1 & Gate 2
  iatShift: number; // 5.0 detik
  iatExpMean: number; // 5.6415 detik
  serviceLognormMu: number; // 3.0356
  serviceLognormSigma: number; // 0.4955
  maneuverPenaltySeconds: number; // 5.0 detik
}

export const DEFAULT_CONFIG: SimulationConfig = {
  seed: 42,
  durationSeconds: 3000,
  bufferLurus: 13,
  numGates: 2,
  iatShift: 5.0,
  iatExpMean: 5.6415,
  serviceLognormMu: 3.0356,
  serviceLognormSigma: 0.4955,
  maneuverPenaltySeconds: 5.0,
};

export type SimEventType =
  | 'ARRIVAL'
  | 'MANEUVER_COMPLETE'
  | 'SERVICE_START'
  | 'SERVICE_END'
  | 'SNAPSHOT';

export interface SimEvent {
  time: number;
  priority: number; // smaller = higher priority at identical timestamp
  seq: number;
  type: SimEventType;
  motorId?: number;
  gateIndex?: 0 | 1;
}

export interface MotorRecord {
  id: number;
  gateIndex: 0 | 1;
  waktuDatang: number;
  isLShape: boolean;
  maneuverStartTime: number | null;
  maneuverEndTime: number | null;
  queueEnterTime: number;
  waktuMulaiLayanan: number | null;
  waktuSelesaiLayanan: number | null;
  wq: number | null; // waktu_mulai_layanan - waktu_datang (memuat +5s jika L-shape + tunggu queue)
  serviceTime: number | null;
  /** Snapshot urutan ke-berapa dalam antrean saat masuk queue (untuk info) */
  queueLengthOnDecision: number;
}

export interface LoggedEvent {
  seq: number;
  time: number;
  type: Exclude<SimEventType, 'SNAPSHOT'>;
  motorId: number;
  gateIndex: 0 | 1;
  detail: string;
}

export interface SecondSnapshot {
  t: number; // 1 .. 3000
  q1: number;
  q2: number;
  qTotal: number;
  busy1: boolean;
  busy2: boolean;
  maneuver1: number;
  maneuver2: number;
}

export interface GateKpi {
  gateNumber: 1 | 2;
  lMax: number;
  l95: number;
  utilizationPct: number; // murni service_time, clipped at durationSeconds
  busySeconds: number;
  servedCount: number;
  avgQueueLength: number;
}

export interface SimulationKpis {
  totalMotorDatang: number;
  totalMotorMulaiDilayani: number;
  totalMotorSelesai: number;
  totalSpillover: number;
  spilloverRatePct: number;
  avgWqSeconds: number;
  maxWqSeconds: number;
  lMaxGate1: number;
  lMaxGate2: number;
  lMaxTotal: number;
  l95Gate1: number;
  l95Gate2: number;
  l95Total: number;
  utilGate1Pct: number;
  utilGate2Pct: number;
  utilAvgPct: number;
  gate1: GateKpi;
  gate2: GateKpi;
}

export interface SimulationResult {
  config: SimulationConfig;
  kpis: SimulationKpis;
  snapshots: SecondSnapshot[]; // length = durationSeconds (3000)
  motors: MotorRecord[];
  eventLog: LoggedEvent[];
}

export interface BatchReplicationRow {
  i: number; // 0 .. 29
  seed: number; // 42 .. 71
  totalDatang: number;
  totalDilayani: number;
  avgWq: number;
  lMaxG1: number;
  lMaxG2: number;
  lMaxTotal: number;
  l95G1: number;
  l95G2: number;
  l95Total: number;
  utilG1: number;
  utilG2: number;
  utilAvg: number;
  spilloverCount: number;
  spilloverPct: number;
}

export interface SummaryStatMetric {
  label: string;
  unit: string;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  ci95HalfWidth: number;
  ci95Lower: number;
  ci95Upper: number;
}

export interface BatchSummaryResult {
  bufferLurus: number;
  replications: number;
  elapsedMs: number;
  rows: BatchReplicationRow[];
  summary: {
    totalDatang: SummaryStatMetric;
    avgWq: SummaryStatMetric;
    lMaxTotal: SummaryStatMetric;
    l95Total: SummaryStatMetric;
    lMaxG1: SummaryStatMetric;
    lMaxG2: SummaryStatMetric;
    l95G1: SummaryStatMetric;
    l95G2: SummaryStatMetric;
    utilG1: SummaryStatMetric;
    utilG2: SummaryStatMetric;
    utilAvg: SummaryStatMetric;
    spilloverPct: SummaryStatMetric;
  };
}
