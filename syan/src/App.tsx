import { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu } from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { Canvas2DSimulation } from './components/Canvas2DSimulation';
import { ControlBar } from './components/ControlBar';
import { MonteCarloPanel } from './components/MonteCarloPanel';
import { BASE_SEED, TrigunaParkingDESEngine } from './des/engine';
import { SimSnapshot } from './des/types';

export function App() {
  const [seed, setSeed] = useState<number>(BASE_SEED);
  const [speed, setSpeed] = useState<number>(10);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const engineRef = useRef<TrigunaParkingDESEngine>(
    new TrigunaParkingDESEngine(BASE_SEED)
  );
  const [snapshot, setSnapshot] = useState<SimSnapshot>(() =>
    engineRef.current.getSnapshot()
  );

  const resetWithSeed = useCallback((targetSeed: number) => {
    setIsRunning(false);
    const nextEngine = new TrigunaParkingDESEngine(targetSeed);
    engineRef.current = nextEngine;
    setSnapshot(nextEngine.getSnapshot());
  }, []);

  const handleSeedChange = (nextSeed: number) => {
    setSeed(nextSeed);
    resetWithSeed(nextSeed);
  };

  const handleReset = () => {
    resetWithSeed(seed);
  };

  const handleFastForward = () => {
    setIsRunning(false);
    engineRef.current.runToCompletion(seed - BASE_SEED);
    setSnapshot(engineRef.current.getSnapshot());
  };

  // Smooth real-time animation loop advancing event-driven DES clock
  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dtRealSec = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const engine = engineRef.current;
      const nextClock = engine.getClock() + dtRealSec * speed;
      engine.advanceTo(nextClock);
      const snap = engine.getSnapshot();
      setSnapshot(snap);

      if (snap.isFinished) {
        setIsRunning(false);
        return;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, speed]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header Identity */}
      <header className="border-b border-slate-800/90 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/20">
              <Cpu className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  Simulasi 2D Sistem Antrean Tap Out Parkir Motor Karcis Triguna —
                  Baseline
                </h1>
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300 ring-1 ring-cyan-500/30">
                  DES Event-Driven (SimPy-Parity)
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Group 3 • Teknik Informatika UIN Syarif Hidayatullah Jakarta • 2 Gate
                Karcis Aktif • Buffer Lurus = 9 • 2 Cabang Spillover L-Shape (+5s)
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 font-mono text-[11px] text-slate-300">
            Durasi: <strong className="text-cyan-300">3.000 dtk (50 mnt)</strong> •
            Replikasi: <strong className="text-amber-300">Seed 42–71</strong>
          </div>
        </div>
      </header>

      {/* Main Dashboard Content */}
      <main className="mx-auto max-w-[1520px] space-y-4 px-4 py-4 sm:px-6">
        <ControlBar
          isRunning={isRunning}
          isFinished={snapshot.isFinished}
          speed={speed}
          seed={seed}
          onTogglePlay={() => setIsRunning((v) => !v)}
          onReset={handleReset}
          onFastForward={handleFastForward}
          onSpeedChange={setSpeed}
          onSeedChange={handleSeedChange}
        />

        <Canvas2DSimulation snapshot={snapshot} isRunning={isRunning} />

        <AnalyticsDashboard snapshot={snapshot} />

        <MonteCarloPanel />
      </main>
    </div>
  );
}

export default App;
