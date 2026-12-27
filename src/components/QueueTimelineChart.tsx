import React, { useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import type { SecondSnapshot } from '../sim/types';

interface QueueTimelineChartProps {
  snapshots: SecondSnapshot[];
  bufferLurus: number;
  currentTime: number;
  durationSeconds: number;
  onSeekTime?: (time: number) => void;
}

const CHART_W = 960;
const CHART_H = 260;
const PAD_L = 44;
const PAD_R = 20;
const PAD_T = 20;
const PAD_B = 34;

export const QueueTimelineChart: React.FC<QueueTimelineChartProps> = ({
  snapshots,
  bufferLurus,
  currentTime,
  durationSeconds,
  onSeekTime,
}) => {
  const [showTotal, setShowTotal] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Downsample per 5 detik untuk SVG path yang sangat cepat & mulus (600 titik)
  const sampled = useMemo(() => {
    if (snapshots.length === 0) return [];
    const step = Math.max(1, Math.floor(snapshots.length / 600));
    const arr: SecondSnapshot[] = [];
    for (let i = 0; i < snapshots.length; i += step) {
      arr.push(snapshots[i]);
    }
    const last = snapshots[snapshots.length - 1];
    if (arr[arr.length - 1]?.t !== last.t) arr.push(last);
    return arr;
  }, [snapshots]);

  const maxY = useMemo(() => {
    let m = bufferLurus + 3;
    for (const s of sampled) {
      if (s.q1 > m) m = s.q1;
      if (s.q2 > m) m = s.q2;
      if (showTotal && s.qTotal > m) m = s.qTotal;
    }
    return Math.ceil(m / 2) * 2;
  }, [sampled, bufferLurus, showTotal]);

  const plotW = CHART_W - PAD_L - PAD_R;
  const plotH = CHART_H - PAD_T - PAD_B;

  const xOf = (t: number) => PAD_L + (t / Math.max(1, durationSeconds)) * plotW;
  const yOf = (q: number) => PAD_T + plotH - (q / Math.max(1, maxY)) * plotH;

  const { pathG1, pathG2, pathTotal } = useMemo(() => {
    const build = (getter: (s: SecondSnapshot) => number) => {
      if (sampled.length === 0) return '';
      return sampled
        .map((s, idx) => {
          const x = (
            PAD_L +
            (s.t / Math.max(1, durationSeconds)) * plotW
          ).toFixed(1);
          const y = (
            PAD_T +
            plotH -
            (getter(s) / Math.max(1, maxY)) * plotH
          ).toFixed(1);
          return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join(' ');
    };
    return {
      pathG1: build((s) => s.q1),
      pathG2: build((s) => s.q2),
      pathTotal: showTotal ? build((s) => s.qTotal) : '',
    };
  }, [sampled, maxY, showTotal, durationSeconds, plotW, plotH]);

  const thresholdY = yOf(bufferLurus);
  const cursorX = xOf(currentTime);

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = Math.max(2, Math.ceil(maxY / 5));
    for (let v = 0; v <= maxY; v += step) {
      ticks.push(v);
    }
    if (!ticks.includes(bufferLurus)) ticks.push(bufferLurus);
    return ticks.sort((a, b) => a - b);
  }, [maxY, bufferLurus]);

  const xTicks = [0, 600, 1200, 1800, 2400, 3000];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (snapshots.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const ratio = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
    const idx = Math.min(
      snapshots.length - 1,
      Math.max(0, Math.round(ratio * (snapshots.length - 1)))
    );
    setHoverIdx(idx);
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSeekTime) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const ratio = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
    onSeekTime(ratio * durationSeconds);
  };

  const hoveredSnap = hoverIdx !== null ? snapshots[hoverIdx] : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Timeline Panjang Antrean (0 – {durationSeconds} detik)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-cyan-300">
            <span className="w-3 h-0.5 bg-cyan-400 inline-block" />
            Gate 1
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
            Gate 2
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="w-3 border-t-2 border-dashed border-rose-400 inline-block" />
            Batas buffer_lurus ({bufferLurus})
          </span>
          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTotal}
              onChange={(e) => setShowTotal(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-0"
            />
            Tampilkan Total (G1+G2)
          </label>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full h-auto cursor-crosshair select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          onClick={handleClick}
        >
          {/* Grid horizontal & Y ticks */}
          {yTicks.map((val) => {
            const y = yOf(val);
            const isThreshold = val === bufferLurus;
            return (
              <g key={val}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={CHART_W - PAD_R}
                  y2={y}
                  stroke={isThreshold ? 'rgba(244, 63, 94, 0.25)' : 'rgba(51, 65, 85, 0.55)'}
                  strokeWidth={1}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] tabular-nums"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* X ticks */}
          {xTicks.map((t) => {
            const x = xOf(t);
            return (
              <g key={t}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={CHART_H - PAD_B}
                  stroke="rgba(51, 65, 85, 0.4)"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={CHART_H - 12}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] tabular-nums"
                >
                  {t}s ({Math.round(t / 60)}m)
                </text>
              </g>
            );
          })}

          {/* Garis Batas Horizontal Putus-Putus buffer_lurus */}
          <line
            x1={PAD_L}
            y1={thresholdY}
            x2={CHART_W - PAD_R}
            y2={thresholdY}
            stroke="#fb7185"
            strokeWidth={1.8}
            strokeDasharray="6 4"
          />
          <text
            x={CHART_W - PAD_R - 4}
            y={thresholdY - 6}
            textAnchor="end"
            className="fill-rose-300 text-[10px] font-semibold"
          >
            Batas L-Shape (buffer = {bufferLurus} motor)
          </text>

          {/* Kurva Total (opsional) */}
          {showTotal && pathTotal && (
            <path
              d={pathTotal}
              fill="none"
              stroke="#818cf8"
              strokeWidth={1.6}
              strokeOpacity={0.75}
            />
          )}

          {/* Kurva Gate 1 & Gate 2 */}
          {pathG2 && (
            <path d={pathG2} fill="none" stroke="#34d399" strokeWidth={1.8} />
          )}
          {pathG1 && (
            <path d={pathG1} fill="none" stroke="#22d3ee" strokeWidth={2} />
          )}

          {/* Cursor waktu playback saat ini */}
          <line
            x1={cursorX}
            y1={PAD_T}
            x2={cursorX}
            y2={CHART_H - PAD_B}
            stroke="#facc15"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />

          {/* Hover marker */}
          {hoveredSnap && (
            <g>
              <line
                x1={xOf(hoveredSnap.t)}
                y1={PAD_T}
                x2={xOf(hoveredSnap.t)}
                y2={CHART_H - PAD_B}
                stroke="#e2e8f0"
                strokeWidth={1}
                strokeOpacity={0.5}
              />
              <circle
                cx={xOf(hoveredSnap.t)}
                cy={yOf(hoveredSnap.q1)}
                r={4}
                fill="#22d3ee"
              />
              <circle
                cx={xOf(hoveredSnap.t)}
                cy={yOf(hoveredSnap.q2)}
                r={4}
                fill="#34d399"
              />
            </g>
          )}
        </svg>

        {hoveredSnap && (
          <div className="mt-1 flex flex-wrap items-center justify-between text-xs text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-1.5 tabular-nums">
            <span>
              Inspeksi <strong className="text-white">t = {hoveredSnap.t}s</strong>{' '}
              (klik grafik untuk lompat waktu)
            </span>
            <div className="flex items-center gap-4">
              <span className="text-cyan-300">G1: {hoveredSnap.q1} mtr</span>
              <span className="text-emerald-300">G2: {hoveredSnap.q2} mtr</span>
              <span className="text-indigo-300">Total: {hoveredSnap.qTotal} mtr</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
