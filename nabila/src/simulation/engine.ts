import {
  Batch30Result,
  GateIndex,
  GateKpi,
  GateRuntime,
  MotorAgent,
  PenaltyMode,
  QueueSnapshot,
  SimEvent,
  SimulationMetrics,
  SingleReplicationRow,
} from './types';
import {
  BARRIER_X,
  GATE_LANE_Y,
  LOKET_X,
  SINK_POS,
  SLOT_1_X,
  SLOT_SPACING,
  SOURCE_POS,
  getLShapeSpilloverPos,
  getStraightSlotPos,
} from './layout';
import { Mulberry32, computeMax, computePercentile, computeStatSummary } from './rng';

export const SIM_DURATION_SEC = 3000; // 50 menit = 3.000 detik
export const BUFFER_LURUS = 9; // 9 motor per gate
export const NGARET_PROB = 0.2; // 20% probabilitas pengendara ngaret
export const NGARET_EXTRA_SEC = 4.0; // +4.0 detik
export const L_PENALTY_SEC = 5.0; // +5.0 detik manuver antrean L-shape

class MinEventHeap {
  private items: SimEvent[] = [];

  peek(): SimEvent | undefined {
    return this.items[0];
  }

  push(ev: SimEvent): void {
    this.items.push(ev);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(this.items[i], this.items[p]) < 0) {
        [this.items[i], this.items[p]] = [this.items[p], this.items[i]];
        i = p;
      } else {
        break;
      }
    }
  }

  pop(): SimEvent | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        let s = i;
        const l = (i << 1) + 1;
        const r = (i << 1) + 2;
        if (l < n && this.cmp(this.items[l], this.items[s]) < 0) s = l;
        if (r < n && this.cmp(this.items[r], this.items[s]) < 0) s = r;
        if (s === i) break;
        [this.items[i], this.items[s]] = [this.items[s], this.items[i]];
        i = s;
      }
    }
    return top;
  }

  private cmp(a: SimEvent, b: SimEvent): number {
    if (a.time !== b.time) return a.time - b.time;
    return a.id - b.id;
  }
}

export class TrigunaParkingSimulation {
  public readonly seed: number;
  public readonly penaltyMode: PenaltyMode;
  public simTime = 0;

  private rng: Mulberry32;
  private calendar = new MinEventHeap();
  private nextEventId = 1;
  private nextMotorId = 1;
  private lastAccumTime = 0;

  public gates: [GateRuntime, GateRuntime, GateRuntime];
  private preQueueTraveling: [number, number, number] = [0, 0, 0];

  public motors: Map<number, MotorAgent> = new Map();
  public snapshots: QueueSnapshot[] = [];

  public totalMotorDatang = 0;
  public totalMotorKeluar = 0;
  public totalSpillover = 0;
  public totalNgaret = 0;

  private sumWq = 0;
  private wqCount = 0;
  private recordVisuals: boolean;

  constructor(seed: number, penaltyMode: PenaltyMode = 'IN_DELAY', recordVisuals = true) {
    this.seed = seed;
    this.penaltyMode = penaltyMode;
    this.recordVisuals = recordVisuals;
    this.rng = new Mulberry32(seed);

    this.gates = [
      this.createGate(0, 'Gate 1', 'delay'),
      this.createGate(1, 'Gate 2', 'delay1'),
      this.createGate(2, 'Gate 3', 'delay2'),
    ];

    this.scheduleInitialEvents();
  }

  private createGate(index: GateIndex, name: string, anylogicName: string): GateRuntime {
    return {
      index,
      name,
      anylogicName,
      queue: [],
      busyMotorId: null,
      busySince: null,
      serviceEndsAt: null,
      totalBusyTime: 0,
      enteredCount: 0,
      servedCount: 0,
      barrierOpenRatio: 0,
      lastOpenTime: -10,
    };
  }

  private scheduleEvent(time: number, type: SimEvent['type'], motorId?: number, gateIndex?: GateIndex): void {
    this.calendar.push({
      id: this.nextEventId++,
      time,
      type,
      motorId,
      gateIndex,
    });
  }

  private scheduleInitialEvents(): void {
    // Schedule 1-second queue snapshots for t = 1..3000
    for (let t = 1; t <= SIM_DURATION_SEC; t++) {
      this.scheduleEvent(t, 'SNAPSHOT_1S');
    }

    // First arrival from source
    const firstIat = this.rng.sampleIAT();
    if (firstIat <= SIM_DURATION_SEC) {
      this.scheduleEvent(firstIat, 'MOTOR_ARRIVAL');
    }
  }

  private accumulateBusyTimeTo(targetTime: number): void {
    const cappedTarget = Math.min(targetTime, SIM_DURATION_SEC);
    const dt = cappedTarget - this.lastAccumTime;
    if (dt > 0) {
      for (const g of this.gates) {
        if (g.busyMotorId !== null) {
          g.totalBusyTime += dt;
        }
      }
      this.lastAccumTime = cappedTarget;
    }
  }

  /** Advance simulation by dtSeconds (up to SIM_DURATION_SEC = 3000s) */
  public step(dtSeconds: number): boolean {
    if (this.simTime >= SIM_DURATION_SEC) return false;
    const targetTime = Math.min(SIM_DURATION_SEC, this.simTime + dtSeconds);

    while (this.calendar.peek() && this.calendar.peek()!.time <= targetTime + 1e-9) {
      const ev = this.calendar.pop()!;
      this.accumulateBusyTimeTo(ev.time);
      this.simTime = ev.time;
      this.processEvent(ev);
    }

    this.accumulateBusyTimeTo(targetTime);
    this.simTime = targetTime;

    if (this.recordVisuals) {
      this.updateVisualKinematics(dtSeconds);
    }

    return this.simTime < SIM_DURATION_SEC;
  }

  /** Fast-forward entire 3000s run cleanly */
  public runToEnd(): void {
    while (this.step(SIM_DURATION_SEC)) {
      // runs all events up to 3000s
    }
  }

  private processEvent(ev: SimEvent): void {
    switch (ev.type) {
      case 'MOTOR_ARRIVAL': {
        this.onMotorArrival();
        const nextIat = this.rng.sampleIAT();
        if (this.simTime + nextIat <= SIM_DURATION_SEC) {
          this.scheduleEvent(this.simTime + nextIat, 'MOTOR_ARRIVAL');
        }
        break;
      }

      case 'ARRIVE_AT_GATE': {
        if (ev.motorId !== undefined && ev.gateIndex !== undefined) {
          this.preQueueTraveling[ev.gateIndex] = Math.max(0, this.preQueueTraveling[ev.gateIndex] - 1);
          const motor = this.motors.get(ev.motorId);
          if (motor) {
            this.enterGateQueueOrService(motor, this.gates[ev.gateIndex]);
          }
        }
        break;
      }

      case 'END_SERVICE': {
        if (ev.gateIndex !== undefined) {
          this.onEndService(this.gates[ev.gateIndex]);
        }
        break;
      }

      case 'SNAPSHOT_1S': {
        const q1 = this.gates[0].queue.length;
        const q2 = this.gates[1].queue.length;
        const q3 = this.gates[2].queue.length;
        this.snapshots.push({
          time: Math.round(ev.time),
          q1,
          q2,
          q3,
          qTotal: q1 + q2 + q3,
        });
        break;
      }
    }
  }

  private onMotorArrival(): void {
    const id = this.nextMotorId++;
    const isNgaret = this.rng.next() < NGARET_PROB;
    if (isNgaret) this.totalNgaret++;
    this.totalMotorDatang++;

    // selectOutput5: load = queue.size() + (delayBusy ? 1 : 0) (+ preQueue if PRE_QUEUE mode)
    const load1 = this.gates[0].queue.length + (this.gates[0].busyMotorId !== null ? 1 : 0) + this.preQueueTraveling[0];
    const load2 = this.gates[1].queue.length + (this.gates[1].busyMotorId !== null ? 1 : 0) + this.preQueueTraveling[1];
    const load3 = this.gates[2].queue.length + (this.gates[2].busyMotorId !== null ? 1 : 0) + this.preQueueTraveling[2];

    let chosenGateIdx: GateIndex;
    if (load1 <= load2 && load1 <= load3) {
      chosenGateIdx = 0;
    } else if (load2 <= load3) {
      chosenGateIdx = 1;
    } else {
      chosenGateIdx = 2;
    }

    const gate = this.gates[chosenGateIdx];
    gate.enteredCount++;

    // Cek antrean L-Shape (buffer_lurus = 9)
    const kenaAntreanL = gate.queue.length >= BUFFER_LURUS;
    if (kenaAntreanL) {
      this.totalSpillover++;
    }

    const motor: MotorAgent = {
      id,
      waktuMasuk: this.simTime,
      waktuMulaiLayanan: null,
      waktuSelesai: null,
      wq: null,
      isNgaret,
      kenaAntreanL,
      gateIndex: chosenGateIdx,
      serviceBaseDuration: 0,
      totalDelayDuration: 0,
      visualState: 'APPROACHING_SELECT',
      x: SOURCE_POS.x,
      y: SOURCE_POS.y,
      angle: 0,
      queueSlot: gate.queue.length,
    };

    this.motors.set(id, motor);

    if (this.penaltyMode === 'PRE_QUEUE' && kenaAntreanL) {
      // Mode pembanding: penalti +5.0s ditempatkan sebelum memasuki Queue loket
      motor.visualState = 'TRAVELING_L_PENALTY';
      this.preQueueTraveling[chosenGateIdx]++;
      this.scheduleEvent(this.simTime + L_PENALTY_SEC, 'ARRIVE_AT_GATE', motor.id, chosenGateIdx);
    } else {
      this.enterGateQueueOrService(motor, gate);
    }
  }

  private enterGateQueueOrService(motor: MotorAgent, gate: GateRuntime): void {
    if (gate.busyMotorId === null && gate.queue.length === 0) {
      this.startGateService(motor, gate);
    } else {
      gate.queue.push(motor.id);
      motor.visualState = 'IN_QUEUE';
      motor.queueSlot = gate.queue.length - 1;
    }
  }

  private startGateService(motor: MotorAgent, gate: GateRuntime): void {
    gate.busyMotorId = motor.id;
    gate.busySince = this.simTime;
    motor.visualState = 'IN_SERVICE';
    motor.queueSlot = -1;

    motor.waktuMulaiLayanan = this.simTime;
    motor.wq = this.simTime - motor.waktuMasuk;
    this.sumWq += motor.wq;
    this.wqCount++;

    const baseSvc = this.rng.sampleBaseServiceTime();
    const ngaretDelay = motor.isNgaret ? NGARET_EXTRA_SEC : 0.0;
    const lDelay = this.penaltyMode === 'IN_DELAY' && motor.kenaAntreanL ? L_PENALTY_SEC : 0.0;
    const totalSvc = baseSvc + ngaretDelay + lDelay;

    motor.serviceBaseDuration = baseSvc;
    motor.totalDelayDuration = totalSvc;

    gate.serviceEndsAt = this.simTime + totalSvc;
    this.scheduleEvent(this.simTime + totalSvc, 'END_SERVICE', motor.id, gate.index);
  }

  private onEndService(gate: GateRuntime): void {
    const finishedId = gate.busyMotorId;
    gate.busyMotorId = null;
    gate.busySince = null;
    gate.serviceEndsAt = null;
    gate.servedCount++;
    gate.lastOpenTime = this.simTime;
    gate.barrierOpenRatio = 1;
    this.totalMotorKeluar++;

    if (finishedId !== null) {
      const m = this.motors.get(finishedId);
      if (m) {
        m.waktuSelesai = this.simTime;
        m.visualState = 'EXITING';
      }
    }

    if (gate.queue.length > 0) {
      const nextId = gate.queue.shift()!;
      const nextMotor = this.motors.get(nextId);
      if (nextMotor) {
        this.startGateService(nextMotor, gate);
      }
      // Update queue slot indices for visual smoothness
      gate.queue.forEach((mId, idx) => {
        const qm = this.motors.get(mId);
        if (qm) qm.queueSlot = idx;
      });
    }
  }

  /** Smooth 2D top-down visual kinematics (purely cosmetic, never alters DES timestamps!) */
  private updateVisualKinematics(dt: number): void {
    const moveFactor = Math.min(1, dt * 6.5);

    // Animate gate barriers closing smoothly after tap out
    for (const g of this.gates) {
      const sinceOpen = this.simTime - g.lastOpenTime;
      g.barrierOpenRatio = sinceOpen >= 0 && sinceOpen < 2.2 ? Math.max(0, 1 - sinceOpen / 2.2) : 0;
    }

    for (const m of this.motors.values()) {
      if (m.visualState === 'DEPARTED') continue;

      let tx = m.x;
      let ty = m.y;
      let targetAngle = 0;

      if (m.visualState === 'TRAVELING_L_PENALTY') {
        const lPos = getLShapeSpilloverPos(m.gateIndex, 9 + (m.id % 4));
        tx = lPos.x;
        ty = lPos.y;
        targetAngle = lPos.angle;
      } else if (m.visualState === 'IN_QUEUE') {
        const gate = this.gates[m.gateIndex];
        const idx = gate.queue.indexOf(m.id);
        const slot = idx >= 0 ? idx : m.queueSlot;
        if (slot < BUFFER_LURUS) {
          const p = getStraightSlotPos(m.gateIndex, slot);
          tx = p.x;
          ty = p.y;
          targetAngle = 0;
        } else {
          const lp = getLShapeSpilloverPos(m.gateIndex, slot);
          tx = lp.x;
          ty = lp.y;
          targetAngle = lp.angle;
        }
      } else if (m.visualState === 'IN_SERVICE') {
        tx = LOKET_X - 8;
        ty = GATE_LANE_Y[m.gateIndex];
        targetAngle = 0;
      } else if (m.visualState === 'EXITING') {
        if (m.x < BARRIER_X + 65) {
          tx = BARRIER_X + 75;
          ty = GATE_LANE_Y[m.gateIndex];
          targetAngle = 0;
        } else {
          tx = SINK_POS.x;
          ty = SINK_POS.y;
          targetAngle = Math.atan2(ty - m.y, tx - m.x);
          if (Math.hypot(SINK_POS.x - m.x, SINK_POS.y - m.y) < 16) {
            m.visualState = 'DEPARTED';
            continue;
          }
        }
      }

      // If motor was just created and moved straight into service or queue, smoothly lerp from source/selectOutput5
      if (m.x < SLOT_1_X - 8 * SLOT_SPACING - 90 && m.visualState === 'IN_SERVICE') {
        // fast glide through lane
      }

      const dx = tx - m.x;
      const dy = ty - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.5) {
        const stepAlpha = m.visualState === 'EXITING' ? Math.min(1, dt * 3.8) : moveFactor;
        m.x += dx * stepAlpha;
        m.y += dy * stepAlpha;
        m.angle = dist > 6 ? Math.atan2(dy, dx) : targetAngle;
      } else {
        m.x = tx;
        m.y = ty;
        m.angle = targetAngle;
      }
    }
  }

  public getMetrics(): SimulationMetrics {
    const elapsed = Math.min(this.simTime, SIM_DURATION_SEC);
    const q1Arr = this.snapshots.map((s) => s.q1);
    const q2Arr = this.snapshots.map((s) => s.q2);
    const q3Arr = this.snapshots.map((s) => s.q3);
    const qTotArr = this.snapshots.map((s) => s.qTotal);

    const makeGateKpi = (idx: GateIndex, arr: number[]): GateKpi => {
      const g = this.gates[idx];
      const util = elapsed > 1e-9 ? Math.min(100, (g.totalBusyTime / elapsed) * 100) : 0;
      return {
        gateIndex: idx,
        name: g.name,
        enteredCount: g.enteredCount,
        servedCount: g.servedCount,
        currentQueue: g.queue.length,
        busy: g.busyMotorId !== null,
        utilizationPct: util,
        lMax: computeMax(arr),
        l95: computePercentile(arr, 95),
      };
    };

    const g1 = makeGateKpi(0, q1Arr);
    const g2 = makeGateKpi(1, q2Arr);
    const g3 = makeGateKpi(2, q3Arr);

    return {
      simTime: this.simTime,
      duration: SIM_DURATION_SEC,
      seed: this.seed,
      penaltyMode: this.penaltyMode,

      totalMotorDatang: this.totalMotorDatang,
      totalMotorKeluar: this.totalMotorKeluar,
      totalSpillover: this.totalSpillover,
      totalNgaret: this.totalNgaret,

      avgWq: this.wqCount > 0 ? this.sumWq / this.wqCount : 0,
      wqSampleCount: this.wqCount,

      lMaxTotal: computeMax(qTotArr),
      l95Total: computePercentile(qTotArr, 95),

      avgUtilizationPct: (g1.utilizationPct + g2.utilizationPct + g3.utilizationPct) / 3,
      spilloverRatePct: this.totalMotorDatang > 0 ? (this.totalSpillover / this.totalMotorDatang) * 100 : 0,

      gates: [g1, g2, g3],
    };
  }
}

/**
 * Jalankan 30 Replikasi Batch Deterministik (i = 0..29, seed = 42 + i)
 */
export function runBatch30Replications(penaltyMode: PenaltyMode): Batch30Result {
  const rows: SingleReplicationRow[] = [];

  for (let i = 0; i < 30; i++) {
    const seed = 42 + i;
    const sim = new TrigunaParkingSimulation(seed, penaltyMode, false);
    sim.runToEnd();
    const m = sim.getMetrics();

    rows.push({
      replicationIndex: i,
      seed,
      totalMasuk: m.totalMotorDatang,
      totalKeluar: m.totalMotorKeluar,
      g1Masuk: m.gates[0].enteredCount,
      g2Masuk: m.gates[1].enteredCount,
      g3Masuk: m.gates[2].enteredCount,
      avgWq: m.avgWq,
      lMaxG1: m.gates[0].lMax,
      lMaxG2: m.gates[1].lMax,
      lMaxG3: m.gates[2].lMax,
      lMaxTotal: m.lMaxTotal,
      l95G1: m.gates[0].l95,
      l95G2: m.gates[1].l95,
      l95G3: m.gates[2].l95,
      l95Total: m.l95Total,
      utilG1: m.gates[0].utilizationPct,
      utilG2: m.gates[1].utilizationPct,
      utilG3: m.gates[2].utilizationPct,
      utilAvg: m.avgUtilizationPct,
      totalSpillover: m.totalSpillover,
      spilloverRatePct: m.spilloverRatePct,
    });
  }

  return {
    penaltyMode,
    rows,
    summary: {
      totalMasuk: computeStatSummary(rows.map((r) => r.totalMasuk)),
      totalKeluar: computeStatSummary(rows.map((r) => r.totalKeluar)),
      avgWq: computeStatSummary(rows.map((r) => r.avgWq)),
      lMaxTotal: computeStatSummary(rows.map((r) => r.lMaxTotal)),
      l95Total: computeStatSummary(rows.map((r) => r.l95Total)),
      utilG1: computeStatSummary(rows.map((r) => r.utilG1)),
      utilG2: computeStatSummary(rows.map((r) => r.utilG2)),
      utilG3: computeStatSummary(rows.map((r) => r.utilG3)),
      utilAvg: computeStatSummary(rows.map((r) => r.utilAvg)),
      spilloverRatePct: computeStatSummary(rows.map((r) => r.spilloverRatePct)),
    },
  };
}
