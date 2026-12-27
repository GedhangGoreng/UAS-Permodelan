import { EventMinHeap } from './minHeap';
import {
  Mulberry32,
  percentileLinear,
  sampleIAT,
  sampleLognormalService,
} from './prng';
import type {
  GateKpi,
  LoggedEvent,
  MotorRecord,
  SecondSnapshot,
  SimulationConfig,
  SimulationKpis,
  SimulationResult,
} from './types';

const PRIORITY_SERVICE_END = 1;
const PRIORITY_MANEUVER_COMPLETE = 2;
const PRIORITY_ARRIVAL = 3;
const PRIORITY_SNAPSHOT = 4;

interface GateState {
  queue: MotorRecord[];
  serverBusy: boolean;
  currentMotor: MotorRecord | null;
  busyUntil: number;
  busySeconds: number;
  servedCount: number;
  maneuveringCount: number;
}

export interface RunOptions {
  /** Rekam event log detail untuk inspeksi & animasi 2D (default: true). Set false saat batch 30 replikasi agar < 20ms. */
  recordTrace?: boolean;
}

/**
 * Menjalankan 1 replikasi Discrete-Event Simulation (DES) secara event-driven murni
 * menggunakan Future Event List (Min-Heap) yang disinkronkan 1:1 dengan logika SimPy.
 */
export function runDesSimulation(
  config: SimulationConfig,
  options: RunOptions = {}
): SimulationResult {
  const recordTrace = options.recordTrace ?? true;
  const rng = new Mulberry32(config.seed);
  const fel = new EventMinHeap();

  const duration = config.durationSeconds;
  const bufferLurus = config.bufferLurus;

  const gates: [GateState, GateState] = [
    {
      queue: [],
      serverBusy: false,
      currentMotor: null,
      busyUntil: 0,
      busySeconds: 0,
      servedCount: 0,
      maneuveringCount: 0,
    },
    {
      queue: [],
      serverBusy: false,
      currentMotor: null,
      busyUntil: 0,
      busySeconds: 0,
      servedCount: 0,
      maneuveringCount: 0,
    },
  ];

  const motors: MotorRecord[] = [];
  const snapshots: SecondSnapshot[] = [];
  const eventLog: LoggedEvent[] = [];

  let nextSeq = 1;
  let nextMotorId = 1;
  let totalMotorDatang = 0;
  let totalSpillover = 0;
  let totalMotorMulaiDilayani = 0;
  let totalMotorSelesai = 0;
  let sumWq = 0;
  let maxWq = 0;

  const logEvt = (
    time: number,
    type: LoggedEvent['type'],
    motorId: number,
    gateIndex: 0 | 1,
    detail: string
  ) => {
    if (!recordTrace) return;
    eventLog.push({
      seq: eventLog.length + 1,
      time,
      type,
      motorId,
      gateIndex,
      detail,
    });
  };

  const startService = (gateIndex: 0 | 1, now: number) => {
    const gate = gates[gateIndex];
    if (gate.serverBusy || gate.queue.length === 0) return;

    const motor = gate.queue.shift()!;
    gate.serverBusy = true;
    gate.currentMotor = motor;

    // Langkah 4: Catat waktu_mulai_layanan = now & hitung Wq_motor = waktu_mulai_layanan - waktu_datang
    motor.waktuMulaiLayanan = now;
    const wq = now - motor.waktuDatang;
    motor.wq = wq;

    totalMotorMulaiDilayani++;
    sumWq += wq;
    if (wq > maxWq) maxWq = wq;

    // Generate service_time = Lognormal(mu=3.0356, sigma=0.4955) murni untuk loket
    const serviceTime = sampleLognormalService(
      rng,
      config.serviceLognormMu,
      config.serviceLognormSigma
    );
    motor.serviceTime = serviceTime;
    const endTime = now + serviceTime;
    motor.waktuSelesaiLayanan = endTime;

    gate.busyUntil = endTime;
    gate.servedCount++;

    // KPI Utilisasi: potong durasi yang melewati t = 3000 agar tidak pernah > 100%
    const clippedBusy = Math.max(0, Math.min(endTime, duration) - now);
    gate.busySeconds += clippedBusy;

    logEvt(
      now,
      'SERVICE_START',
      motor.id,
      gateIndex,
      `Gate ${gateIndex + 1} mulai layani M-${motor.id} (Wq=${wq.toFixed(2)}s, S=${serviceTime.toFixed(2)}s)`
    );

    fel.push({
      time: endTime,
      priority: PRIORITY_SERVICE_END,
      seq: nextSeq++,
      type: 'SERVICE_END',
      motorId: motor.id,
      gateIndex,
    });
  };

  // Jadwalkan snapshot tiap detik t = 1, 2, ..., 3000
  for (let t = 1; t <= duration; t++) {
    fel.push({
      time: t,
      priority: PRIORITY_SNAPSHOT,
      seq: nextSeq++,
      type: 'SNAPSHOT',
    });
  }

  // Jadwalkan kedatangan motor pertama (t = 0 + IAT)
  const firstArrival = sampleIAT(rng, config.iatShift, config.iatExpMean);
  if (firstArrival <= duration) {
    fel.push({
      time: firstArrival,
      priority: PRIORITY_ARRIVAL,
      seq: nextSeq++,
      type: 'ARRIVAL',
    });
  }

  // Main Event Loop (berhenti di t = duration, identik dengan env.run(until=3000))
  while (fel.size > 0) {
    const evt = fel.peek()!;
    if (evt.time > duration) break;
    fel.pop();

    const now = evt.time;

    switch (evt.type) {
      case 'SERVICE_END': {
        const gateIndex = evt.gateIndex!;
        const gate = gates[gateIndex];
        const finishedMotor = gate.currentMotor;
        gate.serverBusy = false;
        gate.currentMotor = null;
        totalMotorSelesai++;

        if (finishedMotor) {
          logEvt(
            now,
            'SERVICE_END',
            finishedMotor.id,
            gateIndex,
            `M-${finishedMotor.id} selesai tap-out di Gate ${gateIndex + 1} (Sink)`
          );
        }

        // Segera tarik motor berikutnya dari queue (FIFO) jika ada
        if (gate.queue.length > 0) {
          startService(gateIndex, now);
        }
        break;
      }

      case 'MANEUVER_COMPLETE': {
        const gateIndex = evt.gateIndex!;
        const gate = gates[gateIndex];
        const motor = motors[evt.motorId! - 1];
        gate.maneuveringCount = Math.max(0, gate.maneuveringCount - 1);

        // Setelah delay 5 detik selesai, motor baru resmi masuk queue gate tersebut
        motor.queueEnterTime = now;
        gate.queue.push(motor);

        logEvt(
          now,
          'MANEUVER_COMPLETE',
          motor.id,
          gateIndex,
          `M-${motor.id} selesai manuver +${config.maneuverPenaltySeconds}s -> masuk antrean Gate ${gateIndex + 1} (q=${gate.queue.length})`
        );

        if (!gate.serverBusy) {
          startService(gateIndex, now);
        }
        break;
      }

      case 'ARRIVAL': {
        // Langkah 1: Catat waktu_datang = now TEPAT saat motor tiba (SEBELUM cek penalti & delay)
        const motorId = nextMotorId++;
        totalMotorDatang++;

        // Langkah 2: Pemilihan Gate (Routing sekali saat datang, tanpa jockeying)
        // Catatan perbandingan opsi routing:
        // - Standar wajib: load = queue.length + (serverBusy ? 1 : 0) [mengukur total beban di jalur gate termasuk yang sedang dilayani]
        // - Alternatif (jika membandingkan dengan pengecekan panjang antrean saja): gunakan gate.queue.length tanpa + (serverBusy ? 1 : 0)
        const load1 = gates[0].queue.length + (gates[0].serverBusy ? 1 : 0);
        const load2 = gates[1].queue.length + (gates[1].serverBusy ? 1 : 0);

        // Pilih gate dengan load terkecil; jika seri (load1 === load2), prioritaskan Gate 1 (index 0)
        const chosenGateIndex: 0 | 1 = load1 <= load2 ? 0 : 1;
        const chosenGate = gates[chosenGateIndex];
        const queueLenAtArrival = chosenGate.queue.length;

        // Langkah 3: Cek Antrean L-Shape & Penalti Manuver
        const isLShape = queueLenAtArrival >= bufferLurus;

        const motor: MotorRecord = {
          id: motorId,
          gateIndex: chosenGateIndex,
          waktuDatang: now,
          isLShape,
          maneuverStartTime: isLShape ? now : null,
          maneuverEndTime: isLShape
            ? now + config.maneuverPenaltySeconds
            : null,
          queueEnterTime: isLShape
            ? now + config.maneuverPenaltySeconds
            : now,
          waktuMulaiLayanan: null,
          waktuSelesaiLayanan: null,
          wq: null,
          serviceTime: null,
          queueLengthOnDecision: queueLenAtArrival,
        };
        motors.push(motor);

        if (isLShape) {
          totalSpillover++;
          chosenGate.maneuveringCount++;

          logEvt(
            now,
            'ARRIVAL',
            motorId,
            chosenGateIndex,
            `M-${motorId} tiba -> Gate ${chosenGateIndex + 1} (q=${queueLenAtArrival} >= ${bufferLurus}) [L-SHAPE +${config.maneuverPenaltySeconds}s]`
          );

          // Delay paralel/non-blocking +5.0 detik sebelum masuk queue
          fel.push({
            time: now + config.maneuverPenaltySeconds,
            priority: PRIORITY_MANEUVER_COMPLETE,
            seq: nextSeq++,
            type: 'MANEUVER_COMPLETE',
            motorId,
            gateIndex: chosenGateIndex,
          });
        } else {
          chosenGate.queue.push(motor);
          logEvt(
            now,
            'ARRIVAL',
            motorId,
            chosenGateIndex,
            `M-${motorId} tiba -> Gate ${chosenGateIndex + 1} (load G1=${load1}, G2=${load2}, q=${queueLenAtArrival})`
          );

          if (!chosenGate.serverBusy) {
            startService(chosenGateIndex, now);
          }
        }

        // Jadwalkan kedatangan berikutnya
        const nextIat = sampleIAT(rng, config.iatShift, config.iatExpMean);
        const nextArrivalTime = now + nextIat;
        if (nextArrivalTime <= duration) {
          fel.push({
            time: nextArrivalTime,
            priority: PRIORITY_ARRIVAL,
            seq: nextSeq++,
            type: 'ARRIVAL',
          });
        }
        break;
      }

      case 'SNAPSHOT': {
        const q1 = gates[0].queue.length;
        const q2 = gates[1].queue.length;
        snapshots.push({
          t: now,
          q1,
          q2,
          qTotal: q1 + q2,
          busy1: gates[0].serverBusy,
          busy2: gates[1].serverBusy,
          maneuver1: gates[0].maneuveringCount,
          maneuver2: gates[1].maneuveringCount,
        });
        break;
      }
    }
  }

  // Hitung 4 KPI Wajib
  const q1Arr = snapshots.map((s) => s.q1);
  const q2Arr = snapshots.map((s) => s.q2);
  const qTotArr = snapshots.map((s) => s.qTotal);

  const lMaxGate1 = q1Arr.length > 0 ? Math.max(...q1Arr) : 0;
  const lMaxGate2 = q2Arr.length > 0 ? Math.max(...q2Arr) : 0;
  const lMaxTotal = qTotArr.length > 0 ? Math.max(...qTotArr) : 0;

  const l95Gate1 = percentileLinear(q1Arr, 95);
  const l95Gate2 = percentileLinear(q2Arr, 95);
  const l95Total = percentileLinear(qTotArr, 95);

  const avgQ1 =
    q1Arr.length > 0 ? q1Arr.reduce((a, b) => a + b, 0) / q1Arr.length : 0;
  const avgQ2 =
    q2Arr.length > 0 ? q2Arr.reduce((a, b) => a + b, 0) / q2Arr.length : 0;

  const utilGate1Pct = Math.min(100, (gates[0].busySeconds / duration) * 100);
  const utilGate2Pct = Math.min(100, (gates[1].busySeconds / duration) * 100);
  const utilAvgPct = (utilGate1Pct + utilGate2Pct) / 2;

  const avgWqSeconds =
    totalMotorMulaiDilayani > 0 ? sumWq / totalMotorMulaiDilayani : 0;
  const spilloverRatePct =
    totalMotorDatang > 0 ? (totalSpillover / totalMotorDatang) * 100 : 0;

  const gate1Kpi: GateKpi = {
    gateNumber: 1,
    lMax: lMaxGate1,
    l95: l95Gate1,
    utilizationPct: utilGate1Pct,
    busySeconds: gates[0].busySeconds,
    servedCount: gates[0].servedCount,
    avgQueueLength: avgQ1,
  };

  const gate2Kpi: GateKpi = {
    gateNumber: 2,
    lMax: lMaxGate2,
    l95: l95Gate2,
    utilizationPct: utilGate2Pct,
    busySeconds: gates[1].busySeconds,
    servedCount: gates[1].servedCount,
    avgQueueLength: avgQ2,
  };

  const kpis: SimulationKpis = {
    totalMotorDatang,
    totalMotorMulaiDilayani,
    totalMotorSelesai,
    totalSpillover,
    spilloverRatePct,
    avgWqSeconds,
    maxWqSeconds: maxWq,
    lMaxGate1,
    lMaxGate2,
    lMaxTotal,
    l95Gate1,
    l95Gate2,
    l95Total,
    utilGate1Pct,
    utilGate2Pct,
    utilAvgPct,
    gate1: gate1Kpi,
    gate2: gate2Kpi,
  };

  return {
    config,
    kpis,
    snapshots,
    motors,
    eventLog,
  };
}

export interface LiveGatePlaybackState {
  gateIndex: 0 | 1;
  queueMotors: MotorRecord[];
  maneuveringMotors: MotorRecord[];
  servingMotor: MotorRecord | null;
  exitingMotors: MotorRecord[];
  serviceProgress: number; // 0..1
}

export interface LivePlaybackState {
  currentTime: number;
  gate1: LiveGatePlaybackState;
  gate2: LiveGatePlaybackState;
  kpis: SimulationKpis;
  recentEvents: LoggedEvent[];
  upcomingEvents: LoggedEvent[];
}

/**
 * Merekonstruksi state antrean, motor yang sedang manuver/dilayani/keluar,
 * serta KPI berjalan pada waktu playback t (0 <= t <= 3000) secara eksak.
 */
export function getPlaybackStateAtTime(
  result: SimulationResult,
  currentTime: number
): LivePlaybackState {
  const t = Math.max(0, Math.min(result.config.durationSeconds, currentTime));
  const exitAnimWindow = 2.2;

  const g1Queue: MotorRecord[] = [];
  const g2Queue: MotorRecord[] = [];
  const g1Maneuver: MotorRecord[] = [];
  const g2Maneuver: MotorRecord[] = [];
  let g1Serving: MotorRecord | null = null;
  let g2Serving: MotorRecord | null = null;
  const g1Exiting: MotorRecord[] = [];
  const g2Exiting: MotorRecord[] = [];

  let totalMotorDatang = 0;
  let totalSpillover = 0;
  let totalMulai = 0;
  let totalSelesai = 0;
  let sumWq = 0;
  let maxWq = 0;
  let busy1 = 0;
  let busy2 = 0;
  let served1 = 0;
  let served2 = 0;

  for (let i = 0; i < result.motors.length; i++) {
    const m = result.motors[i];
    if (m.waktuDatang > t) break; // motors terurut berdasarkan waktuDatang

    totalMotorDatang++;
    if (m.isLShape) totalSpillover++;

    const isG1 = m.gateIndex === 0;

    if (
      m.isLShape &&
      m.maneuverEndTime !== null &&
      t < m.maneuverEndTime
    ) {
      if (isG1) g1Maneuver.push(m);
      else g2Maneuver.push(m);
    } else if (
      m.queueEnterTime <= t &&
      (m.waktuMulaiLayanan === null || t < m.waktuMulaiLayanan)
    ) {
      if (isG1) g1Queue.push(m);
      else g2Queue.push(m);
    } else if (
      m.waktuMulaiLayanan !== null &&
      m.waktuMulaiLayanan <= t &&
      (m.waktuSelesaiLayanan === null || t < m.waktuSelesaiLayanan)
    ) {
      if (isG1) g1Serving = m;
      else g2Serving = m;
    } else if (
      m.waktuSelesaiLayanan !== null &&
      t >= m.waktuSelesaiLayanan &&
      t < m.waktuSelesaiLayanan + exitAnimWindow
    ) {
      if (isG1) g1Exiting.push(m);
      else g2Exiting.push(m);
    }

    if (m.waktuMulaiLayanan !== null && m.waktuMulaiLayanan <= t) {
      totalMulai++;
      const wq = m.wq ?? 0;
      sumWq += wq;
      if (wq > maxWq) maxWq = wq;

      const end = m.waktuSelesaiLayanan ?? t;
      const busyDelta = Math.max(0, Math.min(end, t) - m.waktuMulaiLayanan);
      if (isG1) {
        busy1 += busyDelta;
        served1++;
      } else {
        busy2 += busyDelta;
        served2++;
      }
    }

    if (m.waktuSelesaiLayanan !== null && m.waktuSelesaiLayanan <= t) {
      totalSelesai++;
    }
  }

  g1Queue.sort((a, b) => a.queueEnterTime - b.queueEnterTime || a.id - b.id);
  g2Queue.sort((a, b) => a.queueEnterTime - b.queueEnterTime || a.id - b.id);

  // Gunakan snapshots sampai floor(t) untuk Lmax & L95 berjalan
  const snapIdx = Math.floor(t);
  const activeSnaps = result.snapshots.slice(0, snapIdx);
  const q1Arr = activeSnaps.map((s) => s.q1);
  const q2Arr = activeSnaps.map((s) => s.q2);
  const qTotArr = activeSnaps.map((s) => s.qTotal);

  const lMaxGate1 =
    q1Arr.length > 0 ? Math.max(...q1Arr, g1Queue.length) : g1Queue.length;
  const lMaxGate2 =
    q2Arr.length > 0 ? Math.max(...q2Arr, g2Queue.length) : g2Queue.length;
  const lMaxTotal =
    qTotArr.length > 0
      ? Math.max(...qTotArr, g1Queue.length + g2Queue.length)
      : g1Queue.length + g2Queue.length;

  const l95Gate1 =
    q1Arr.length > 0 ? percentileLinear(q1Arr, 95) : g1Queue.length;
  const l95Gate2 =
    q2Arr.length > 0 ? percentileLinear(q2Arr, 95) : g2Queue.length;
  const l95Total =
    qTotArr.length > 0
      ? percentileLinear(qTotArr, 95)
      : g1Queue.length + g2Queue.length;

  const avgQ1 =
    q1Arr.length > 0
      ? q1Arr.reduce((a, b) => a + b, 0) / q1Arr.length
      : g1Queue.length;
  const avgQ2 =
    q2Arr.length > 0
      ? q2Arr.reduce((a, b) => a + b, 0) / q2Arr.length
      : g2Queue.length;

  const denom = t > 0 ? t : 1;
  const utilGate1Pct = t > 0 ? Math.min(100, (busy1 / denom) * 100) : 0;
  const utilGate2Pct = t > 0 ? Math.min(100, (busy2 / denom) * 100) : 0;

  // Jika t == durationSeconds persis, kembalikan result.kpis agar persis tanpa rounding diff
  const kpis: SimulationKpis =
    t >= result.config.durationSeconds
      ? result.kpis
      : {
          totalMotorDatang,
          totalMotorMulaiDilayani: totalMulai,
          totalMotorSelesai: totalSelesai,
          totalSpillover,
          spilloverRatePct:
            totalMotorDatang > 0
              ? (totalSpillover / totalMotorDatang) * 100
              : 0,
          avgWqSeconds: totalMulai > 0 ? sumWq / totalMulai : 0,
          maxWqSeconds: maxWq,
          lMaxGate1,
          lMaxGate2,
          lMaxTotal,
          l95Gate1,
          l95Gate2,
          l95Total,
          utilGate1Pct,
          utilGate2Pct,
          utilAvgPct: (utilGate1Pct + utilGate2Pct) / 2,
          gate1: {
            gateNumber: 1,
            lMax: lMaxGate1,
            l95: l95Gate1,
            utilizationPct: utilGate1Pct,
            busySeconds: busy1,
            servedCount: served1,
            avgQueueLength: avgQ1,
          },
          gate2: {
            gateNumber: 2,
            lMax: lMaxGate2,
            l95: l95Gate2,
            utilizationPct: utilGate2Pct,
            busySeconds: busy2,
            servedCount: served2,
            avgQueueLength: avgQ2,
          },
        };

  const progressOf = (m: MotorRecord | null): number => {
    if (!m || m.waktuMulaiLayanan === null || !m.serviceTime) return 0;
    return Math.max(0, Math.min(1, (t - m.waktuMulaiLayanan) / m.serviceTime));
  };

  // Event log slicing untuk FEL & Trace Inspector
  let splitIdx = result.eventLog.length;
  for (let i = 0; i < result.eventLog.length; i++) {
    if (result.eventLog[i].time > t) {
      splitIdx = i;
      break;
    }
  }
  const recentEvents = result.eventLog
    .slice(Math.max(0, splitIdx - 12), splitIdx)
    .reverse();
  const upcomingEvents = result.eventLog.slice(splitIdx, splitIdx + 12);

  return {
    currentTime: t,
    gate1: {
      gateIndex: 0,
      queueMotors: g1Queue,
      maneuveringMotors: g1Maneuver,
      servingMotor: g1Serving,
      exitingMotors: g1Exiting,
      serviceProgress: progressOf(g1Serving),
    },
    gate2: {
      gateIndex: 1,
      queueMotors: g2Queue,
      maneuveringMotors: g2Maneuver,
      servingMotor: g2Serving,
      exitingMotors: g2Exiting,
      serviceProgress: progressOf(g2Serving),
    },
    kpis,
    recentEvents,
    upcomingEvents,
  };
}
