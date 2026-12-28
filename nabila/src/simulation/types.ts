export type PenaltyMode = 'IN_DELAY' | 'PRE_QUEUE';

export type GateIndex = 0 | 1 | 2; // 0 = Gate 1 (delay), 1 = Gate 2 (delay1), 2 = Gate 3 (delay2)

export type MotorVisualState =
  | 'APPROACHING_SELECT'
  | 'TRAVELING_L_PENALTY'
  | 'IN_QUEUE'
  | 'IN_SERVICE'
  | 'EXITING'
  | 'DEPARTED';

export type EventType =
  | 'MOTOR_ARRIVAL'
  | 'ARRIVE_AT_GATE'
  | 'END_SERVICE'
  | 'SNAPSHOT_1S';

export interface SimEvent {
  id: number;
  time: number; // detik (0..3000)
  type: EventType;
  motorId?: number;
  gateIndex?: GateIndex;
}

export interface MotorAgent {
  id: number;
  waktuMasuk: number; // detik
  waktuMulaiLayanan: number | null; // detik
  waktuSelesai: number | null; // detik
  wq: number | null; // waktuMulaiLayanan - waktuMasuk

  isNgaret: boolean; // 20% probability -> +4.0s
  kenaAntreanL: boolean; // queue >= 9 at arrival -> +5.0s
  gateIndex: GateIndex; // chosen at selectOutput5, no jockeying

  serviceBaseDuration: number;
  totalDelayDuration: number;

  // 2D Top-Down Visual & Spatial State
  visualState: MotorVisualState;
  x: number;
  y: number;
  angle: number; // radians
  queueSlot: number; // 0-indexed position in gate queue
}

export interface GateRuntime {
  index: GateIndex;
  name: string;
  anylogicName: string;
  queue: number[]; // motor IDs waiting in queue
  busyMotorId: number | null;
  busySince: number | null;
  serviceEndsAt: number | null;
  totalBusyTime: number; // seconds, capped at t = 3000
  enteredCount: number; // beban masuk ke gate ini
  servedCount: number; // selesai dilayani di gate ini
  barrierOpenRatio: number; // 0 = closed, 1 = open (visual animation)
  lastOpenTime: number;
}

export interface QueueSnapshot {
  time: number; // 1..3000
  q1: number;
  q2: number;
  q3: number;
  qTotal: number;
}

export interface GateKpi {
  gateIndex: GateIndex;
  name: string;
  enteredCount: number;
  servedCount: number;
  currentQueue: number;
  busy: boolean;
  utilizationPct: number;
  lMax: number;
  l95: number;
}

export interface SimulationMetrics {
  simTime: number; // 0..3000
  duration: number; // 3000
  seed: number;
  penaltyMode: PenaltyMode;

  totalMotorDatang: number;
  totalMotorKeluar: number;
  totalSpillover: number;
  totalNgaret: number;

  avgWq: number; // rata-rata waktu tunggu (detik)
  wqSampleCount: number;

  lMaxTotal: number;
  l95Total: number;

  avgUtilizationPct: number;
  spilloverRatePct: number;

  gates: [GateKpi, GateKpi, GateKpi];
}

export interface SingleReplicationRow {
  replicationIndex: number; // 0..29
  seed: number;
  totalMasuk: number;
  totalKeluar: number;
  g1Masuk: number;
  g2Masuk: number;
  g3Masuk: number;
  avgWq: number;
  lMaxG1: number;
  lMaxG2: number;
  lMaxG3: number;
  lMaxTotal: number;
  l95G1: number;
  l95G2: number;
  l95G3: number;
  l95Total: number;
  utilG1: number;
  utilG2: number;
  utilG3: number;
  utilAvg: number;
  totalSpillover: number;
  spilloverRatePct: number;
}

export interface StatSummary {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  ci95Half: number;
  ci95Low: number;
  ci95High: number;
}

export interface Batch30Result {
  penaltyMode: PenaltyMode;
  rows: SingleReplicationRow[];
  summary: {
    totalMasuk: StatSummary;
    totalKeluar: StatSummary;
    avgWq: StatSummary;
    lMaxTotal: StatSummary;
    l95Total: StatSummary;
    utilG1: StatSummary;
    utilG2: StatSummary;
    utilG3: StatSummary;
    utilAvg: StatSummary;
    spilloverRatePct: StatSummary;
  };
}
