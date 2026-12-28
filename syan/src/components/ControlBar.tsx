import React from 'react';
import { FastForward, Pause, Play, RotateCcw, Hash, Gauge } from 'lucide-react';
import { BASE_SEED, NUM_REPLICATIONS } from '../des/engine';

interface ControlBarProps {
  isRunning: boolean;
  isFinished: boolean;
  speed: number;
  seed: number;
  onTogglePlay: () => void;
  onReset: () => void;
  onFastForward: () => void;
  onSpeedChange: (speed: number) => void;
  onSeedChange: (seed: number) => void;
}

const SPEED_OPTIONS = [1, 5, 10, 30, 60];
const SEED_OPTIONS = Array.from(
  { length: NUM_REPLICATIONS },
  (_, i) => BASE_SEED + i
);

export const ControlBar: React.FC<ControlBarProps> = ({
  isRunning,
  isFinished,
  speed,
  seed,
  onTogglePlay,
  onReset,
  onFastForward,
  onSpeedChange,
  onSeedChange,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 px-4 py-3 shadow-lg">
      {/* Transport Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={onTogglePlay}
          disabled={isFinished}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            isFinished
              ? 'cursor-not-allowed bg-slate-800 text-slate-500'
              : isRunning
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
          }`}
        >
          {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isRunning ? 'Pause' : isFinished ? 'Selesai (3000s)' : 'Play'}
        </button>

        <button
          onClick={onFastForward}
          disabled={isFinished}
          title="Selesaikan single run sampai t = 3000 detik secara instan"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/60 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FastForward className="h-4 w-4 text-emerald-400" />
          Selesaikan (t=3000s)
        </button>

        <button
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-500/60 hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4 text-rose-400" />
          Reset
        </button>
      </div>

      {/* Speed Selector: 1x, 5x, 10x, 30x, 60x */}
      <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5">
        <Gauge className="h-3.5 w-3.5 text-cyan-400" />
        <span className="text-[11px] font-medium text-slate-400">Speed:</span>
        <div className="flex items-center gap-1">
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => onSpeedChange(opt)}
              className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
                speed === opt
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/50'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {opt}x
            </button>
          ))}
        </div>
      </div>

      {/* Seed Selector 42..71 */}
      <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5">
        <Hash className="h-3.5 w-3.5 text-amber-400" />
        <span className="text-[11px] font-medium text-slate-400">
          Seed (42–71):
        </span>
        <select
          value={seed}
          onChange={(e) => onSeedChange(Number(e.target.value))}
          className="rounded-lg bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-amber-300 focus:outline-none"
        >
          {SEED_OPTIONS.map((s, idx) => (
            <option key={s} value={s} className="bg-slate-900 text-slate-100">
              Seed {s} (Rep #{idx})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
