import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bike,
  FastForward,
  FlaskConical,
  Gauge,
  Info,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import {
  BUFFER_LURUS,
  SIM_DURATION_SEC,
  TrigunaParkingSimulation,
  runBatch30Replications,
} from './simulation/engine';
import { Batch30Result, PenaltyMode } from './simulation/types';
import { ParkingCanvas2D } from './components/ParkingCanvas2D';
import { TimelineChart } from './components/TimelineChart';
import { Batch30Panel } from './components/Batch30Panel';

const SPEEDS = [1, 5, 10, 30, 60] as const;

export function App() {
  const [seed, setSeed] = useState<number>(42);
  const [penaltyMode, setPenaltyMode] = useState<PenaltyMode>('IN_DELAY');
  const [speed, setSpeed] = useState<number>(10);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [tickVersion, setTickVersion] = useState<number>(0);
  const [selectedMotorId, setSelectedMotorId] = useState<number | null>(null);
  const [batchResult, setBatchResult] = useState<Batch30Result | null>(null);

  const simRef = useRef<TrigunaParkingSimulation>(new TrigunaParkingSimulation(42, 'IN_DELAY', true));

  const resetSimulation = useCallback(
    (nextSeed: number = seed, nextMode: PenaltyMode = penaltyMode) => {
      setIsRunning(false);
      simRef.current = new TrigunaParkingSimulation(nextSeed, nextMode, true);
      setSelectedMotorId(null);
      setTickVersion((v) => v + 1);
    },
    [seed, penaltyMode]
  );

  const handleSeedChange = (newSeed: number) => {
    const clamped = Math.max(42, Math.min(71, newSeed));
    setSeed(clamped);
    resetSimulation(clamped, penaltyMode);
  };

  const handlePenaltyModeChange = (mode: PenaltyMode) => {
    setPenaltyMode(mode);
    resetSimulation(seed, mode);
  };

  const handleRunToEnd = () => {
    setIsRunning(false);
    simRef.current.runToEnd();
    setTickVersion((v) => v + 1);
  };

  const handleRunBatch30 = () => {
    const res = runBatch30Replications(penaltyMode);
    setBatchResult(res);
  };

  // Smooth real-time animation loop (dt in seconds = dtReal * speed)
  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dtReal = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      const dtSimSec = dtReal * speed;

      const alive = simRef.current.step(dtSimSec);
      setTickVersion((v) => v + 1);

      if (!alive) {
        setIsRunning(false);
        return;
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, speed]);

  const sim = simRef.current;
  const metrics = sim.getMetrics();
  const progressPct = Math.min(100, (metrics.simTime / SIM_DURATION_SEC) * 100);
  const selectedMotor = selectedMotorId !== null ? sim.motors.get(selectedMotorId) ?? null : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header & Project Identity */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 ring-1 ring-cyan-500/40">
              <Bike className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                  Simulasi 2D Sistem Antrean Tap Out Parkir Motor Karcis Triguna — Skenario Tambah Gate (3 Gate Karcis)
                </h1>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  3 Gate Aktif · Agent isNgaret
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Group 3, Teknik Informatika UIN Syarif Hidayatullah Jakarta · Durasi 50 menit (3.000 detik) · Buffer Lurus = {BUFFER_LURUS} motor/gate
              </p>
            </div>
          </div>

          {/* Simulation Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Play / Pause */}
            <button
              onClick={() => {
                if (metrics.simTime >= SIM_DURATION_SEC) {
                  resetSimulation(seed, penaltyMode);
                  setIsRunning(true);
                } else {
                  setIsRunning((r) => !r);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                isRunning
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              }`}
            >
              {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isRunning ? 'Pause' : metrics.simTime >= SIM_DURATION_SEC ? 'Ulangi' : 'Play'}
            </button>

            {/* Fast-Forward to 3000s */}
            <button
              onClick={handleRunToEnd}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              title="Selesaikan simulasi hingga t = 3000 detik"
            >
              <FastForward className="h-3.5 w-3.5" /> Selesai (3000s)
            </button>

            {/* Reset */}
            <button
              onClick={() => resetSimulation(seed, penaltyMode)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>

            {/* Seed Selector (42..71) */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs">
              <span className="text-slate-400">Seed:</span>
              <select
                value={seed}
                onChange={(e) => handleSeedChange(Number(e.target.value))}
                className="bg-transparent font-mono font-semibold text-cyan-300 focus:outline-none"
              >
                {Array.from({ length: 30 }, (_, i) => 42 + i).map((s) => (
                  <option key={s} value={s} className="bg-slate-900 text-slate-100">
                    {s} (i={s - 42})
                  </option>
                ))}
              </select>
            </div>

            {/* Speed Selector */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSpeed(sp)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                    speed === sp
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1 w-full bg-slate-900">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-all duration-100"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[1560px] space-y-4 px-4 py-4">
        {/* Control Bar: Penalty +5s Position Toggle & Agent Status Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-200">Posisi Penalti Antrean L (+5.0s):</span>
            <button
              onClick={() => handlePenaltyModeChange('IN_DELAY')}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                penaltyMode === 'IN_DELAY'
                  ? 'border-orange-500/60 bg-orange-500/20 text-orange-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              Di Blok Delay Loket (Sesuai Nabila)
            </button>
            <button
              onClick={() => handlePenaltyModeChange('PRE_QUEUE')}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                penaltyMode === 'PRE_QUEUE'
                  ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              Travel Delay Sebelum Queue (Pembanding)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500 ring-1 ring-sky-200" /> Motor Normal
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-500 ring-1 ring-yellow-300" /> Ngaret +4s (20%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500 ring-1 ring-orange-200" /> Antrean L +5s (Q ≥ 9)
            </span>
            <span className="text-slate-400">
              Ngaret terdeteksi: <strong className="font-mono text-purple-300">{metrics.totalNgaret}</strong> motor
            </span>
          </div>
        </div>

        {/* 4 Mandatory KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            icon={<Timer className="h-4 w-4 text-amber-400" />}
            title="1. Rata-rata Waktu Tunggu (Wq)"
            value={`${metrics.avgWq.toFixed(2)} detik`}
            detail={`Dari ${metrics.wqSampleCount} motor mulai dilayani · Masuk: ${metrics.totalMotorDatang} | Keluar: ${metrics.totalMotorKeluar}`}
            accent="text-amber-300"
          />
          <KpiCard
            icon={<Activity className="h-4 w-4 text-cyan-400" />}
            title="2. Antrean Maks (Lmax) & Persentil 95 (L95)"
            value={`Lmax: ${metrics.lMaxTotal} · L95: ${metrics.l95Total.toFixed(1)}`}
            detail={`G1: ${metrics.gates[0].lMax} (${metrics.gates[0].l95.toFixed(1)}) · G2: ${metrics.gates[1].lMax} (${metrics.gates[1].l95.toFixed(1)}) · G3: ${metrics.gates[2].lMax} (${metrics.gates[2].l95.toFixed(1)})`}
            accent="text-cyan-300"
          />
          <KpiCard
            icon={<Gauge className="h-4 w-4 text-emerald-400" />}
            title="3. Utilisasi Gate (ρ Rata-rata)"
            value={`${metrics.avgUtilizationPct.toFixed(2)}%`}
            detail={`G1: ${metrics.gates[0].utilizationPct.toFixed(1)}% · G2: ${metrics.gates[1].utilizationPct.toFixed(1)}% · G3: ${metrics.gates[2].utilizationPct.toFixed(1)}%`}
            accent="text-emerald-300"
          />
          <KpiCard
            icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
            title="4. Spillover Rate Antrean L-Shape"
            value={`${metrics.spilloverRatePct.toFixed(2)}%`}
            detail={`${metrics.totalSpillover} motor spillover (Q ≥ 9) dari ${metrics.totalMotorDatang} kedatangan`}
            accent={metrics.spilloverRatePct > 5 ? 'text-rose-400' : 'text-slate-100'}
          />
        </div>

        {/* 2D Top-Down AnyLogic-Style Canvas */}
        <ParkingCanvas2D
          simRef={simRef}
          tickVersion={tickVersion}
          selectedMotorId={selectedMotorId}
          onSelectMotor={setSelectedMotorId}
        />

        {/* Selected Motor Inspector + Spec Reference */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Inspektor Agent Motor (Klik Motor di Kanvas)
              </span>
              {selectedMotor && (
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  Motor #{selectedMotor.id}
                </span>
              )}
            </div>
            {selectedMotor ? (
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950/75 p-2.5 font-mono text-[11px]">
                <div>
                  <span className="text-slate-400">Gate Pilihan: </span>
                  <span className="text-white">Gate {selectedMotor.gateIndex + 1}</span>
                </div>
                <div>
                  <span className="text-slate-400">State: </span>
                  <span className="text-cyan-300">{selectedMotor.visualState}</span>
                </div>
                <div>
                  <span className="text-slate-400">waktuMasuk: </span>
                  <span className="text-white">{selectedMotor.waktuMasuk.toFixed(2)}s</span>
                </div>
                <div>
                  <span className="text-slate-400">Wq_motor: </span>
                  <span className="text-amber-300">
                    {selectedMotor.wq !== null ? `${selectedMotor.wq.toFixed(2)}s` : 'Menunggu...'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">isNgaret (+4s): </span>
                  <span className={selectedMotor.isNgaret ? 'font-bold text-purple-300' : 'text-slate-300'}>
                    {String(selectedMotor.isNgaret)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">kenaAntreanL (+5s): </span>
                  <span className={selectedMotor.kenaAntreanL ? 'font-bold text-orange-300' : 'text-slate-300'}>
                    {String(selectedMotor.kenaAntreanL)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
                Klik salah satu motor di kanvas untuk memeriksa atribut waktuMasuk, isNgaret, kenaAntreanL, &amp; Wq.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 lg:col-span-7">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <Info className="h-3.5 w-3.5 text-cyan-400" />
              Spesifikasi Matematis &amp; Alur DES + ABM
            </div>
            <div className="grid grid-cols-1 gap-2 font-mono text-[11px] text-slate-300 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-950/70 p-2">
                <div>• IAT: 5.0 + Exp(mean = 5.6415) dtk</div>
                <div>• Service: exp(3.0356 + 0.4955·Z) dtk</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2">
                <div>• isNgaret: P = 20% (u &lt; 0.2) → +4.0s</div>
                <div>• L-Shape: Q ≥ 9 (buffer_lurus=9) → +5.0s</div>
              </div>
            </div>
          </div>
        </div>

        {/* Timeline & Gate Load Analysis */}
        <TimelineChart snapshots={sim.snapshots} metrics={metrics} />

        {/* Batch 30 Replications Section */}
        <div className="pt-2">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-300">
            <FlaskConical className="h-4 w-4" />
            <span>Eksperimen Batch 30 Replikasi &amp; Verifikasi SimPy</span>
          </div>
          <Batch30Panel
            penaltyMode={penaltyMode}
            result={batchResult}
            onRunBatch={handleRunBatch30}
          />
        </div>
      </main>
    </div>
  );
}

const KpiCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  value: string;
  detail: string;
  accent: string;
}> = ({ icon, title, value, detail, accent }) => (
  <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
    <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
      {icon}
      <span>{title}</span>
    </div>
    <div className={`mt-1 font-mono text-xl font-bold tracking-tight ${accent}`}>{value}</div>
    <div className="mt-1 truncate text-[11px] text-slate-400" title={detail}>
      {detail}
    </div>
  </div>
);

export default App;
