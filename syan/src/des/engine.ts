import {
  ENTRY_SPAWN_POINT,
  getGateExitPoint,
  getGateOverflowQueuePoint,
  getGateServicePoint,
  getGateSpilloverPoint,
  getGateStraightSlotPoint,
} from './layoutCoords';
import { MinHeap } from './minHeap';
import {
  Mulberry32,
  sampleInterArrivalSeconds,
  sampleServiceTimeSeconds,
} from './prng';
import { computeAggregateStats, percentileLinear } from './statistics';
import {
  AggregateStats,
  GateId,
  GateLiveMetrics,
  MotorEntity,
  Point2D,
  QueueTimelinePoint,
  ReplicationResult,
  SimEvent,
  SimSnapshot,
  SpilloverBranch,
} from './types';

export const SIM_DURATION_SECONDS = 3000; // 50 minutes
export const BUFFER_LURUS = 9;
export const MANEUVER_PENALTY_SECONDS = 5.0;
export const NUM_REPLICATIONS = 30;
export const BASE_SEED = 42;

interface InternalGateState {
  id: GateId;
  busy: boolean;
  servingMotorId: number | null;
  queue: number[]; // motor IDs currently waiting in queue
  maneuveringA: number[]; // motor IDs currently doing +5s in Branch A
  maneuveringB: number[]; // motor IDs currently doing +5s in Branch B
  spilloverCount: number;
  completedBusyTime: number;
  serviceStartTime: number | null;
  serviceEndTime: number | null;
}

export class TrigunaParkingDESEngine {
  private seed: number;
  private rngArrival: Mulberry32;
  private rngService: Mulberry32;
  private fel: MinHeap<SimEvent>;

  private clock = 0;
  private seqCounter = 0;
  private motorCounter = 0;

  private totalMotorDatang = 0;
  private totalDilayaniMulai = 0;
  private totalSelesaiKeluar = 0;
  private totalSpillover = 0;

  private motors: Map<number, MotorEntity> = new Map();
  private exitingVisualMotors: MotorEntity[] = [];

  private gates!: Record<GateId, InternalGateState>;

  private wqSamples: number[] = [];
  private snapshotsG1: number[] = [];
  private snapshotsG2: number[] = [];
  private snapshotsTot: number[] = [];
  private timeline: QueueTimelinePoint[] = [];

  constructor(seed: number) {
    this.seed = seed;
    // Separate deterministic streams seeded from seed so arrivals & services remain reproducible
    this.rngArrival = new Mulberry32(seed);
    this.rngService = new Mulberry32((seed ^ 0x9e3779b9) >>> 0);
    this.fel = new MinHeap<SimEvent>((a, b) => {
      if (a.time !== b.time) return a.time - b.time;
      if (a.priorityOrder !== b.priorityOrder) return a.priorityOrder - b.priorityOrder;
      return a.seq - b.seq;
    });
    this.init();
  }

  private init(): void {
    this.clock = 0;
    this.seqCounter = 0;
    this.motorCounter = 0;
    this.totalMotorDatang = 0;
    this.totalDilayaniMulai = 0;
    this.totalSelesaiKeluar = 0;
    this.totalSpillover = 0;

    this.motors.clear();
    this.exitingVisualMotors = [];
    this.fel.clear();

    this.wqSamples = [];
    this.snapshotsG1 = [];
    this.snapshotsG2 = [];
    this.snapshotsTot = [];
    this.timeline = [];

    this.gates = {
      1: {
        id: 1,
        busy: false,
        servingMotorId: null,
        queue: [],
        maneuveringA: [],
        maneuveringB: [],
        spilloverCount: 0,
        completedBusyTime: 0,
        serviceStartTime: null,
        serviceEndTime: null,
      },
      2: {
        id: 2,
        busy: false,
        servingMotorId: null,
        queue: [],
        maneuveringA: [],
        maneuveringB: [],
        spilloverCount: 0,
        completedBusyTime: 0,
        serviceStartTime: null,
        serviceEndTime: null,
      },
    };

    // Schedule 1-second snapshots t = 1..3000 (priorityOrder 10 so queue state reflects events <= t)
    for (let t = 1; t <= SIM_DURATION_SECONDS; t++) {
      this.scheduleEvent(t, 'SNAPSHOT_1S', 10);
    }

    // Schedule first motor arrival
    const firstArrival = sampleInterArrivalSeconds(this.rngArrival);
    if (firstArrival <= SIM_DURATION_SECONDS) {
      this.scheduleEvent(firstArrival, 'ARRIVAL', 1);
    }
  }

  private scheduleEvent(
    time: number,
    type: SimEvent['type'],
    priorityOrder: number,
    extra?: Partial<SimEvent>
  ): void {
    this.seqCounter += 1;
    this.fel.push({
      time,
      seq: this.seqCounter,
      priorityOrder,
      type,
      ...extra,
    });
  }

  public getClock(): number {
    return this.clock;
  }

  public isFinished(): boolean {
    return this.clock >= SIM_DURATION_SECONDS;
  }

  /** Advance simulation clock smoothly to targetTime, executing all events <= targetTime */
  public advanceTo(targetTime: number): void {
    const clampedTarget = Math.min(targetTime, SIM_DURATION_SECONDS);
    while (true) {
      const next = this.fel.peek();
      if (!next || next.time > clampedTarget) {
        break;
      }
      this.fel.pop();
      this.clock = next.time;
      this.processEvent(next);
    }
    this.clock = clampedTarget;
  }

  /** Run entire 3000-second replication instantaneously */
  public runToCompletion(repIndex = 0): ReplicationResult {
    this.advanceTo(SIM_DURATION_SECONDS);
    return this.buildReplicationResult(repIndex);
  }

  private processEvent(ev: SimEvent): void {
    switch (ev.type) {
      case 'ARRIVAL':
        this.handleArrival();
        break;
      case 'MANEUVER_END':
        this.handleManeuverEnd(ev.motorId!, ev.gateId!);
        break;
      case 'SERVICE_END':
        this.handleServiceEnd(ev.motorId!, ev.gateId!);
        break;
      case 'SNAPSHOT_1S':
        this.handleSnapshot1s(ev.time);
        break;
    }
  }

  private handleArrival(): void {
    // Schedule next arrival within 0 <= t <= 3000
    const nextArrival = this.clock + sampleInterArrivalSeconds(this.rngArrival);
    if (nextArrival <= SIM_DURATION_SECONDS) {
      this.scheduleEvent(nextArrival, 'ARRIVAL', 1);
    }

    this.motorCounter += 1;
    this.totalMotorDatang += 1;
    const waktuDatang = this.clock;

    // Routing: load = queue.length + (serverBusy ? 1 : 0), tie-breaker Gate 1
    const g1 = this.gates[1];
    const g2 = this.gates[2];
    const load1 = g1.queue.length + (g1.busy ? 1 : 0);
    const load2 = g2.queue.length + (g2.busy ? 1 : 0);
    const chosenGateId: GateId = load1 <= load2 ? 1 : 2;
    const gate = this.gates[chosenGateId];

    // Check buffer_lurus = 9
    if (gate.queue.length < BUFFER_LURUS) {
      const motor: MotorEntity = {
        id: this.motorCounter,
        gateId: chosenGateId,
        state: 'queuing',
        isLShape: false,
        spilloverBranch: null,
        waktuDatang,
        waktuMasukQueue: this.clock,
        waktuMulaiLayanan: null,
        waktuSelesaiLayanan: null,
        wq: null,
        serviceTime: null,
        fromPoint: { ...ENTRY_SPAWN_POINT },
        toPoint: { ...ENTRY_SPAWN_POINT },
        moveStartTime: this.clock,
        moveEndTime: this.clock,
        headingRad: 0,
      };
      this.motors.set(motor.id, motor);
      this.enterQueueOrStartService(motor, gate, ENTRY_SPAWN_POINT);
    } else {
      // L-Shape Spillover!
      this.totalSpillover += 1;
      const branch: SpilloverBranch =
        gate.spilloverCount % 2 === 0 ? 'A' : 'B';
      gate.spilloverCount += 1;

      const branchArr = branch === 'A' ? gate.maneuveringA : gate.maneuveringB;
      const targetPos = getGateSpilloverPoint(
        chosenGateId,
        branch,
        branchArr.length
      );

      const motor: MotorEntity = {
        id: this.motorCounter,
        gateId: chosenGateId,
        state: 'maneuvering',
        isLShape: true,
        spilloverBranch: branch,
        waktuDatang,
        waktuMasukQueue: null,
        waktuMulaiLayanan: null,
        waktuSelesaiLayanan: null,
        wq: null,
        serviceTime: null,
        fromPoint: { ...ENTRY_SPAWN_POINT },
        toPoint: targetPos,
        moveStartTime: this.clock,
        moveEndTime: this.clock + 1.4,
        headingRad: Math.atan2(
          targetPos.y - ENTRY_SPAWN_POINT.y,
          targetPos.x - ENTRY_SPAWN_POINT.x
        ),
      };

      this.motors.set(motor.id, motor);
      branchArr.push(motor.id);

      // +5.0s non-blocking maneuver penalty (SimPy: yield env.timeout(5))
      this.scheduleEvent(
        this.clock + MANEUVER_PENALTY_SECONDS,
        'MANEUVER_END',
        2,
        { motorId: motor.id, gateId: chosenGateId }
      );
    }
  }

  private handleManeuverEnd(motorId: number, gateId: GateId): void {
    const motor = this.motors.get(motorId);
    const gate = this.gates[gateId];
    if (!motor) return;

    const branchArr =
      motor.spilloverBranch === 'A' ? gate.maneuveringA : gate.maneuveringB;
    const idx = branchArr.indexOf(motorId);
    if (idx !== -1) branchArr.splice(idx, 1);

    // Reposition remaining maneuvering motors in that branch
    this.repositionBranchVisuals(gateId, motor.spilloverBranch ?? 'A');

    motor.waktuMasukQueue = this.clock;
    const curPos = this.interpolatePos(motor, this.clock);
    this.enterQueueOrStartService(motor, gate, curPos);
  }

  private enterQueueOrStartService(
    motor: MotorEntity,
    gate: InternalGateState,
    originPos: Point2D
  ): void {
    if (!gate.busy && gate.queue.length === 0) {
      this.startService(motor, gate, originPos);
    } else {
      motor.state = 'queuing';
      gate.queue.push(motor.id);
      this.repositionQueueVisuals(gate.id, motor.id, originPos);
    }
  }

  private startService(
    motor: MotorEntity,
    gate: InternalGateState,
    originPos: Point2D
  ): void {
    const serviceTime = sampleServiceTimeSeconds(this.rngService);
    const endTime = this.clock + serviceTime;

    gate.busy = true;
    gate.servingMotorId = motor.id;
    gate.serviceStartTime = this.clock;
    gate.serviceEndTime = endTime;

    // Clipped pure service busy time within [0, 3000]
    const clippedBusy = Math.max(
      0,
      Math.min(endTime, SIM_DURATION_SECONDS) - this.clock
    );
    gate.completedBusyTime += clippedBusy;

    motor.state = 'in_service';
    motor.waktuMulaiLayanan = this.clock;
    motor.waktuSelesaiLayanan = endTime;
    motor.serviceTime = serviceTime;
    motor.wq = this.clock - motor.waktuDatang;

    this.totalDilayaniMulai += 1;
    this.wqSamples.push(motor.wq);

    const boothPos = getGateServicePoint(gate.id);
    motor.fromPoint = { ...originPos };
    motor.toPoint = boothPos;
    motor.moveStartTime = this.clock;
    motor.moveEndTime = this.clock + Math.min(1.1, serviceTime * 0.35);
    motor.headingRad = Math.atan2(
      boothPos.y - originPos.y,
      boothPos.x - originPos.x
    );

    this.scheduleEvent(endTime, 'SERVICE_END', 3, {
      motorId: motor.id,
      gateId: gate.id,
    });
  }

  private handleServiceEnd(motorId: number, gateId: GateId): void {
    const gate = this.gates[gateId];
    const motor = this.motors.get(motorId);

    if (motor) {
      this.motors.delete(motorId);
      this.totalSelesaiKeluar += 1;
      motor.state = 'exiting';
      const boothPos = getGateServicePoint(gateId);
      const exitPos = getGateExitPoint(gateId);
      motor.fromPoint = boothPos;
      motor.toPoint = exitPos;
      motor.moveStartTime = this.clock;
      motor.moveEndTime = this.clock + 1.4;
      motor.headingRad = 0;
      this.exitingVisualMotors.push(motor);
      if (this.exitingVisualMotors.length > 24) {
        this.exitingVisualMotors.shift();
      }
    }

    gate.busy = false;
    gate.servingMotorId = null;
    gate.serviceStartTime = null;
    gate.serviceEndTime = null;

    if (gate.queue.length > 0) {
      const nextMotorId = gate.queue.shift()!;
      const nextMotor = this.motors.get(nextMotorId);
      if (nextMotor) {
        const curPos = this.interpolatePos(nextMotor, this.clock);
        this.repositionQueueVisuals(gateId, -1, curPos);
        this.startService(nextMotor, gate, curPos);
      }
    }
  }

  private handleSnapshot1s(t: number): void {
    const q1 = this.gates[1].queue.length;
    const q2 = this.gates[2].queue.length;
    const qTot = q1 + q2;

    this.snapshotsG1.push(q1);
    this.snapshotsG2.push(q2);
    this.snapshotsTot.push(qTot);
    this.timeline.push({ t, q1, q2, qTot });
  }

  private repositionBranchVisuals(gateId: GateId, branch: SpilloverBranch): void {
    const gate = this.gates[gateId];
    const arr = branch === 'A' ? gate.maneuveringA : gate.maneuveringB;
    for (let i = 0; i < arr.length; i++) {
      const m = this.motors.get(arr[i]);
      if (!m) continue;
      const target = getGateSpilloverPoint(gateId, branch, i);
      const cur = this.interpolatePos(m, this.clock);
      if (Math.hypot(target.x - cur.x, target.y - cur.y) > 2) {
        m.fromPoint = cur;
        m.toPoint = target;
        m.moveStartTime = this.clock;
        m.moveEndTime = this.clock + 0.6;
        m.headingRad = Math.atan2(target.y - cur.y, target.x - cur.x);
      }
    }
  }

  private repositionQueueVisuals(
    gateId: GateId,
    justArrivedId: number,
    originPos: Point2D
  ): void {
    const queue = this.gates[gateId].queue;
    for (let i = 0; i < queue.length; i++) {
      const m = this.motors.get(queue[i]);
      if (!m) continue;
      const target =
        i < BUFFER_LURUS
          ? getGateStraightSlotPoint(gateId, i)
          : getGateOverflowQueuePoint(
              gateId,
              m.spilloverBranch ?? (i % 2 === 0 ? 'A' : 'B'),
              i - BUFFER_LURUS
            );

      if (m.id === justArrivedId) {
        m.fromPoint = { ...originPos };
        m.toPoint = target;
        m.moveStartTime = this.clock;
        m.moveEndTime = this.clock + 1.0;
        m.headingRad = Math.atan2(
          target.y - originPos.y,
          target.x - originPos.x
        );
      } else {
        const cur = this.interpolatePos(m, this.clock);
        if (Math.hypot(target.x - cur.x, target.y - cur.y) > 1.5) {
          m.fromPoint = cur;
          m.toPoint = target;
          m.moveStartTime = this.clock;
          m.moveEndTime = this.clock + 0.55;
          m.headingRad = Math.atan2(target.y - cur.y, target.x - cur.x);
        }
      }
    }
  }

  private interpolatePos(m: MotorEntity, now: number): Point2D {
    const dur = m.moveEndTime - m.moveStartTime;
    if (dur <= 1e-6 || now >= m.moveEndTime) return { ...m.toPoint };
    if (now <= m.moveStartTime) return { ...m.fromPoint };
    const t = (now - m.moveStartTime) / dur;
    const smooth = t * t * (3 - 2 * t);
    return {
      x: m.fromPoint.x + (m.toPoint.x - m.fromPoint.x) * smooth,
      y: m.fromPoint.y + (m.toPoint.y - m.fromPoint.y) * smooth,
    };
  }

  /**
   * Computes live clipped utilization up to current `clock` (or 3000 when finished).
   * Note: gate.completedBusyTime already holds clipped busy duration for started services up to 3000,
   * so for live view at clock < 3000 we subtract any unelapsed future portion of an active service.
   */
  private computeGateLiveUtilizationPct(gate: InternalGateState): number {
    if (this.clock <= 1e-6) return 0;
    let busyUpToClock = gate.completedBusyTime;
    if (gate.busy && gate.serviceEndTime !== null) {
      const clippedEnd = Math.min(gate.serviceEndTime, SIM_DURATION_SECONDS);
      if (clippedEnd > this.clock) {
        busyUpToClock -= clippedEnd - this.clock;
      }
    }
    const denom = this.isFinished() ? SIM_DURATION_SECONDS : this.clock;
    return Math.min(100, Math.max(0, (busyUpToClock / denom) * 100));
  }

  private buildGateMetrics(gateId: GateId): GateLiveMetrics {
    const gate = this.gates[gateId];
    const snaps = gateId === 1 ? this.snapshotsG1 : this.snapshotsG2;
    const lMax = snaps.length > 0 ? Math.max(...snaps) : gate.queue.length;
    const l95 =
      snaps.length > 0 ? percentileLinear(snaps, 95) : gate.queue.length;

    return {
      gateId,
      busy: gate.busy,
      servingMotorId: gate.servingMotorId,
      queueLength: gate.queue.length,
      maneuverCountA: gate.maneuveringA.length,
      maneuverCountB: gate.maneuveringB.length,
      spilloverCount: gate.spilloverCount,
      utilizationPct: this.computeGateLiveUtilizationPct(gate),
      lMax,
      l95,
      serviceStartTime: gate.serviceStartTime,
      serviceEndTime: gate.serviceEndTime,
    };
  }

  public getSnapshot(): SimSnapshot {
    const g1 = this.buildGateMetrics(1);
    const g2 = this.buildGateMetrics(2);

    const avgWq =
      this.wqSamples.length > 0
        ? this.wqSamples.reduce((a, b) => a + b, 0) / this.wqSamples.length
        : 0;

    const lMaxTotal =
      this.snapshotsTot.length > 0
        ? Math.max(...this.snapshotsTot)
        : g1.queueLength + g2.queueLength;
    const l95Total =
      this.snapshotsTot.length > 0
        ? percentileLinear(this.snapshotsTot, 95)
        : g1.queueLength + g2.queueLength;

    const spilloverRatePct =
      this.totalMotorDatang > 0
        ? (this.totalSpillover / this.totalMotorDatang) * 100
        : 0;

    const visibleMotors: MotorEntity[] = [...this.motors.values()];
    for (const ex of this.exitingVisualMotors) {
      if (this.clock <= ex.moveEndTime + 0.15) {
        visibleMotors.push(ex);
      }
    }

    return {
      seed: this.seed,
      clock: this.clock,
      durationSeconds: SIM_DURATION_SECONDS,
      isFinished: this.isFinished(),
      totalMotorDatang: this.totalMotorDatang,
      totalDilayaniMulai: this.totalDilayaniMulai,
      totalSelesaiKeluar: this.totalSelesaiKeluar,
      totalSpillover: this.totalSpillover,
      spilloverRatePct,
      avgWq,
      lMaxTotal,
      l95Total,
      avgUtilizationPct: (g1.utilizationPct + g2.utilizationPct) / 2,
      gates: { 1: g1, 2: g2 },
      motors: visibleMotors,
      timeline: [...this.timeline],
      upcomingEventsCount: this.fel.size,
    };
  }

  public buildReplicationResult(repIndex: number): ReplicationResult {
    const snap = this.getSnapshot();
    return {
      i: repIndex,
      seed: this.seed,
      totalDatang: snap.totalMotorDatang,
      totalDilayaniMulai: snap.totalDilayaniMulai,
      wqMean: snap.avgWq,
      lMaxG1: snap.gates[1].lMax,
      lMaxG2: snap.gates[2].lMax,
      lMaxTot: snap.lMaxTotal,
      l95G1: snap.gates[1].l95,
      l95G2: snap.gates[2].l95,
      l95Tot: snap.l95Total,
      utilG1Pct: snap.gates[1].utilizationPct,
      utilG2Pct: snap.gates[2].utilizationPct,
      utilAvgPct: snap.avgUtilizationPct,
      spilloverCount: snap.totalSpillover,
      spilloverPct: snap.spilloverRatePct,
    };
  }
}

export interface BatchReplicationSummary {
  results: ReplicationResult[];
  runtimeMs: number;
  summary: {
    wq: AggregateStats;
    lMaxTot: AggregateStats;
    l95Tot: AggregateStats;
    utilG1: AggregateStats;
    utilG2: AggregateStats;
    utilAvg: AggregateStats;
    spilloverPct: AggregateStats;
    totalDatang: AggregateStats;
  };
}

export function runBatch30Replications(): BatchReplicationSummary {
  const t0 = performance.now();
  const results: ReplicationResult[] = [];
  for (let i = 0; i < NUM_REPLICATIONS; i++) {
    const seed = BASE_SEED + i;
    const engine = new TrigunaParkingDESEngine(seed);
    results.push(engine.runToCompletion(i));
  }
  const t1 = performance.now();

  return {
    results,
    runtimeMs: t1 - t0,
    summary: {
      wq: computeAggregateStats(results.map((r) => r.wqMean)),
      lMaxTot: computeAggregateStats(results.map((r) => r.lMaxTot)),
      l95Tot: computeAggregateStats(results.map((r) => r.l95Tot)),
      utilG1: computeAggregateStats(results.map((r) => r.utilG1Pct)),
      utilG2: computeAggregateStats(results.map((r) => r.utilG2Pct)),
      utilAvg: computeAggregateStats(results.map((r) => r.utilAvgPct)),
      spilloverPct: computeAggregateStats(results.map((r) => r.spilloverPct)),
      totalDatang: computeAggregateStats(results.map((r) => r.totalDatang)),
    },
  };
}
