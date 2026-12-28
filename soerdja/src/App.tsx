import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  BookCheck,
  Info,
  Layers,
  X,
} from 'lucide-react';
import { BatchReplicationsPanel } from './components/BatchReplicationsPanel';
import { FormulaValidationTab } from './components/FormulaValidationTab';
import { KpiCards } from './components/KpiCards';
import { QueueTimelineChart } from './components/QueueTimelineChart';
import { SimulationCanvas } from './components/SimulationCanvas';
import { TopControlBar } from './components/TopControlBar';
import { runBatchReplications } from './sim/batchRunner';
import { getPlaybackStateAtTime, runDesSimulation } from './sim/desEngine';
import {
  DEFAULT_CONFIG,
  type BatchSummaryResult,
  type MotorRecord,
  type PresetMode,
  type SimulationConfig,
} from './sim/types';

type ActiveTab = 'visual' | 'batch' | 'validation';

export function App() {
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_CONFIG);
  const [activeTab, setActiveTab] = useState<ActiveTab>('visual');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(10);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [selectedMotor, setSelectedMotor] = useState<MotorRecord | null>(null);

  // Jalankan 1 replikasi penuh (0..3000s) secara deterministik tiap seed/buffer berubah
  const simulationResult = useMemo(
    () => runDesSimulation(config, { recordTrace: true }),
    [config]
  );

  // Batch 30 replikasi (Seed 42..71) — cepat (< 1 detik)
  const [batchResult, setBatchResult] = useState<BatchSummaryResult | null>(
    () => runBatchReplications(DEFAULT_CONFIG, 30, 42)
  );

  // Rekonstruksi state playback pada waktu currentTime
  const playback = useMemo(
    () => getPlaybackStateAtTime(simulationResult, currentTime),
    [simulationResult, currentTime]
  );

  const presetMode: PresetMode =
    config.bufferLurus === 13
      ? 'pindah_gate'
      : config.bufferLurus === 9
        ? 'baseline'
        : 'custom';

  // Loop animasi 60fps menggunakan requestAnimationFrame
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying || activeTab !== 'visual') {
      lastFrameRef.current = null;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = (ts: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = ts;
      }
      const dt = Math.min(0.05, (ts - lastFrameRef.current) / 1000);
      lastFrameRef.current = ts;

      setCurrentTime((prev) => {
        const next = prev + dt * speed;
        if (next >= config.durationSeconds) {
          setIsPlaying(false);
          return config.durationSeconds;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, speed, config.durationSeconds, activeTab]);

  const handleTogglePlay = () => {
    if (!isPlaying && currentTime >= config.durationSeconds) {
      setCurrentTime(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedMotor(null);
  };

  const handleChangeSeed = (seed: number) => {
    setConfig((prev) => ({ ...prev, seed }));
    setCurrentTime(0);
    setSelectedMotor(null);
  };

  const handleChangeBufferLurus = (bufferLurus: number) => {
    const nextCfg = { ...config, bufferLurus };
    setConfig(nextCfg);
    setCurrentTime(0);
    setSelectedMotor(null);
    setBatchResult(runBatchReplications(nextCfg, 30, 42));
  };

  const handleRunBatch = () => {
    setBatchResult(runBatchReplications(config, 30, 42));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header Identitas Proyek */}
      <header className="border-b border-slate-800/90 bg-slate-900/70 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 mt-0.5">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                Simulasi 2D Sistem Antrean Tap Out Parkir Motor Karcis Triguna — Skenario Pindah Gate
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-0.5">
                <span className="text-cyan-300 font-medium">
                  Group 3 • Teknik Informatika UIN Syarif Hidayatullah Jakarta
                </span>
                <span className="hidden sm:inline text-slate-600">|</span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  Relokasi fisik pos gate (jalur lurus {config.bufferLurus} motor/gate), tanpa jockeying
                </span>
              </div>
            </div>
          </div>

          {/* Navigasi Tab */}
          <nav className="flex items-center gap-1.5 rounded-xl bg-slate-950 p-1 border border-slate-800">
            <button
              onClick={() => setActiveTab('visual')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'visual'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Activity className="w-4 h-4" />
              Visual 2D &amp; KPI
            </button>
            <button
              onClick={() => setActiveTab('batch')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'batch'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <BarChart2 className="w-4 h-4" />
              Batch 30 Replikasi
            </button>
            <button
              onClick={() => setActiveTab('validation')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'validation'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <BookCheck className="w-4 h-4" />
              Validasi Rumus &amp; FEL
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Panel Kontrol selalu mudah diakses di tab Visual & Validation */}
        {activeTab !== 'batch' && (
          <TopControlBar
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onReset={handleReset}
            seed={config.seed}
            onChangeSeed={handleChangeSeed}
            speed={speed}
            onChangeSpeed={setSpeed}
            bufferLurus={config.bufferLurus}
            onChangeBufferLurus={handleChangeBufferLurus}
            presetMode={presetMode}
            currentTime={currentTime}
            durationSeconds={config.durationSeconds}
            onSeekTime={(t) => setCurrentTime(t)}
          />
        )}

        {activeTab === 'visual' && (
          <>
            {/* 4 Kartu KPI Real-Time */}
            <KpiCards
              kpis={playback.kpis}
              bufferLurus={config.bufferLurus}
              currentTime={playback.currentTime}
            />

            {/* Visualisasi 2D Top-Down AnyLogic Style */}
            <SimulationCanvas
              playback={playback}
              bufferLurus={config.bufferLurus}
              durationSeconds={config.durationSeconds}
              isPlaying={isPlaying}
              speed={speed}
              onSelectMotor={setSelectedMotor}
            />

            {/* Kartu Inspektor Entitas Motor jika user mengklik motor di canvas */}
            {selectedMotor && (
              <div className="rounded-xl border border-cyan-500/40 bg-slate-900/90 p-4 flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-bold text-sm text-cyan-300">
                    Inspeksi Motor #{selectedMotor.id}
                  </span>
                  <span>
                    Gate Tujuan:{' '}
                    <strong className="text-white">
                      Gate {selectedMotor.gateIndex + 1}
                    </strong>
                  </span>
                  <span>
                    Waktu Datang:{' '}
                    <strong className="text-white">
                      {selectedMotor.waktuDatang.toFixed(2)}s
                    </strong>
                  </span>
                  <span>
                    L-Shape Spillover:{' '}
                    <strong
                      className={
                        selectedMotor.isLShape
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }
                    >
                      {selectedMotor.isLShape ? 'Ya (+5.0s manuver)' : 'Tidak'}
                    </strong>
                  </span>
                  <span>
                    Mulai Layanan:{' '}
                    <strong className="text-white">
                      {selectedMotor.waktuMulaiLayanan !== null
                        ? `${selectedMotor.waktuMulaiLayanan.toFixed(2)}s`
                        : 'Masih mengantre'}
                    </strong>
                  </span>
                  <span>
                    Wq:{' '}
                    <strong className="text-cyan-300">
                      {selectedMotor.wq !== null
                        ? `${selectedMotor.wq.toFixed(2)}s`
                        : '—'}
                    </strong>
                  </span>
                  <span>
                    Service Time:{' '}
                    <strong className="text-emerald-300">
                      {selectedMotor.serviceTime !== null
                        ? `${selectedMotor.serviceTime.toFixed(2)}s`
                        : '—'}
                    </strong>
                  </span>
                </div>
                <button
                  onClick={() => setSelectedMotor(null)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Tutup inspeksi motor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Grafik Timeline Antrean SVG */}
            <QueueTimelineChart
              snapshots={simulationResult.snapshots}
              bufferLurus={config.bufferLurus}
              currentTime={playback.currentTime}
              durationSeconds={config.durationSeconds}
              onSeekTime={(t) => setCurrentTime(t)}
            />
          </>
        )}

        {activeTab === 'batch' && (
          <BatchReplicationsPanel
            config={config}
            batchResult={batchResult}
            onRunBatch={handleRunBatch}
          />
        )}

        {activeTab === 'validation' && (
          <FormulaValidationTab
            config={config}
            recentEvents={playback.recentEvents}
            upcomingEvents={playback.upcomingEvents}
          />
        )}
      </main>
    </div>
  );
}

export default App;
