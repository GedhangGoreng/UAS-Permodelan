export type GateId = 1 | 2;
export type SpilloverBranch = 'A' | 'B';

export type MotorVisualState =
  | 'maneuvering' // undergoing +5.0s L-shape maneuver in Cabang A or B
  | 'queuing'     // waiting in gate queue
  | 'in_service'  // at gate booth paying ticket
  | 'exiting';    // leaving barrier toward sink

export interface Point2D {
  x: number;
  y: number;
}

export interface MotorEntity {
  id: number;
  gateId: GateId;
  state: MotorVisualState;
  isLShape: boolean;
  spilloverBranch: SpilloverBranch | null;
  waktuDatang: number;
  waktuMasukQueue: number | null;
  waktuMulaiLayanan: number | null;
  waktuSelesaiLayanan: number | null;
  wq: number | null;
  serviceTime: number | null;
  fromPoint: Point2D;
  toPoint: Point2D;
  moveStartTime: number;
  moveEndTime: number;
  headingRad: number;
}

export type EventType =
  | 'ARRIVAL'
  | 'MANEUVER_END'
  | 'SERVICE_END'
  | 'SNAPSHOT_1S';

export interface SimEvent {
  time: number;
  seq: number;
  priorityOrder: number; // ensures snapshot runs after simultaneous events
  type: EventType;
  motorId?: number;
  gateId?: GateId;
}

export interface QueueTimelinePoint {
  t: number; // 1..3000 seconds
  q1: number;
  q2: number;
  qTot: number;
}

export interface GateLiveMetrics {
  gateId: GateId;
  busy: boolean;
  servingMotorId: number | null;
  queueLength: number;
  maneuverCountA: number;
  maneuverCountB: number;
  spilloverCount: number;
  utilizationPct: number;
  lMax: number;
  l95: number;
  serviceStartTime: number | null;
  serviceEndTime: number | null;
}

export interface SimSnapshot {
  seed: number;
  clock: number; // seconds in [0, 3000]
  durationSeconds: number;
  isFinished: boolean;
  totalMotorDatang: number;
  totalDilayaniMulai: number;
  totalSelesaiKeluar: number;
  totalSpillover: number;
  spilloverRatePct: number;
  avgWq: number;
  lMaxTotal: number;
  l95Total: number;
  avgUtilizationPct: number;
  gates: Record<GateId, GateLiveMetrics>;
  motors: MotorEntity[];
  timeline: QueueTimelinePoint[];
  upcomingEventsCount: number;
}

export interface ReplicationResult {
  i: number;
  seed: number;
  totalDatang: number;
  totalDilayaniMulai: number;
  wqMean: number;
  lMaxG1: number;
  lMaxG2: number;
  lMaxTot: number;
  l95G1: number;
  l95G2: number;
  l95Tot: number;
  utilG1Pct: number;
  utilG2Pct: number;
  utilAvgPct: number;
  spilloverCount: number;
  spilloverPct: number;
}

export interface AggregateStats {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  ci95HalfWidth: number;
}
