import React from 'react';
import { Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { PresetMode } from '../sim/types';

interface TopControlBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  seed: number;
  onChangeSeed: (seed: number) => void;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  bufferLurus: number;
  onChangeBufferLurus: (val: number) => void;
  presetMode: PresetMode;
  currentTime: number;
  durationSeconds: number;
  onSeekTime: (t: number) => void;
}

const SPEEDS = [1, 5, 10, 30, 60];

export const TopControlBar: React.FC<TopControlBarProps> = ({
  isPlaying,
  onTogglePlay,
  onReset,
  seed,
  onChangeSeed,
  speed,
  onChangeSpeed,
  bufferLurus,
  onChangeBufferLurus,
  presetMode,
  currentTime,
  durationSeconds,
  onSeekTime,
}) => {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Tombol Playback + Speed */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onTogglePlay}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              isPlaying
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                {currentTime >= durationSeconds ? 'Putar Ulang' : 'Play'}
              </>
            )}
          </button>

          <button
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 text-sm font-medium transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>

          {/* Speed Multipliers */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 ml-1">
            <span className="text-[11px] text-slate-400 px-1.5 font-medium">
              Speed
            </span>
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                className={`px-2 py-1 rounded text-xs font-mono font-semibold transition cursor-pointer ${
                  speed === s
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        {/* Seed Selector (42..71) & Preset Buffer Switch */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5">
            <label
              htmlFor="seed-select"
              className="text-xs font-medium text-slate-400"
            >
              Seed:
            </label>
            <select
              id="seed-select"
              value={seed}
              onChange={(e) => onChangeSeed(Number(e.target.value))}
              className="bg-transparent text-xs font-mono font-semibold text-cyan-300 focus:outline-none cursor-pointer"
            >
              {Array.from({ length: 30 }, (_, idx) => 42 + idx).map((s) => (
                <option key={s} value={s} className="bg-slate-900 text-slate-100">
                  {s} (i={s - 42})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-1">
            <button
              onClick={() => onChangeBufferLurus(13)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                presetMode === 'pindah_gate'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Pindah Gate (13/gate - Utama)
            </button>
            <button
              onClick={() => onChangeBufferLurus(9)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                presetMode === 'baseline'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Baseline (9/gate)
            </button>

            <div className="flex items-center gap-1 pl-1.5 pr-1 border-l border-slate-800">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="number"
                min={1}
                max={30}
                value={bufferLurus}
                aria-label="Custom buffer_lurus"
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!Number.isNaN(v) && v >= 1 && v <= 30) {
                    onChangeBufferLurus(v);
                  }
                }}
                className="w-12 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-xs font-mono text-center text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Scrub Timeline Slider */}
      <div className="flex items-center gap-3 pt-1">
        <span className="text-[11px] font-mono text-slate-400 tabular-nums w-16">
          {currentTime.toFixed(0)}s
        </span>
        <input
          type="range"
          min={0}
          max={durationSeconds}
          step={1}
          value={Math.min(durationSeconds, Math.floor(currentTime))}
          onChange={(e) => onSeekTime(Number(e.target.value))}
          className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
        />
        <span className="text-[11px] font-mono text-slate-400 tabular-nums w-24 text-right">
          {durationSeconds}s (50m)
        </span>
      </div>
    </div>
  );
};
