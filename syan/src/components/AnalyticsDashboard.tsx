import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookCheck,
  Clock,
  Gauge,
  Layers,
} from 'lucide-react';
import {
  BUFFER_LURUS,
  MANEUVER_PENALTY_SECONDS,
  SIM_DURATION_SECONDS,
} from '../des/engine';
import {
  IAT_EXP_MEAN_SEC,
  IAT_SHIFT_SEC,
  SERVICE_LOGNORMAL_MU,
  SERVICE_LOGNORMAL_SIGMA,
} from '../des/prng';
import { QueueTimelinePoint, SimSnapshot } from '../des/types';

interface AnalyticsDashboardProps {
  snapshot: SimSnapshot;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  snapshot,
}) => {
  const g1 = snapshot.gates[1];
  const g2 = snapshot.gates[2];

  return (
    <div className="space-y-4">
      {/* 4 Wajib KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Wq */}
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900/95 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>1. Rata-rata Waktu Tunggu (Wq)</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-amber-300">
              {snapshot.avgWq.toFixed(2)}
            </span>
            <span className="text-xs font-medium text-slate-400">detik</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            Dari <strong className="text-slate-200">{snapshot.totalDilayaniMulai}</strong>{' '}
            motor mulai dilayani (t ≤ {SIM_DURATION_SECONDS}s) • Termasuk penalti +5s
            L-Shape
          </div>
        </div>

        {/* KPI 2: Lmax & L95 */}
        <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/95 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>2. Antrean Lmax &amp; Persentil L95</span>
            <Layers className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <div>
              <span className="text-[10px] uppercase text-slate-400">Tot Lmax </span>
              <span className="font-mono text-2xl font-bold text-cyan-300">
                {snapshot.lMaxTotal}
              </span>
            </div>
            <div className="border-l border-slate-700 pl-3">
              <span className="text-[10px] uppercase text-slate-400">Tot L95 </span>
              <span className="font-mono text-xl font-bold text-sky-200">
                {snapshot.l95Total.toFixed(1)}
              </span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-300">
            <span>
              G1: <strong className="text-sky-300">{g1.lMax}</strong> /{' '}
              {g1.l95.toFixed(1)}
            </span>
            <span>
              G2: <strong className="text-emerald-300">{g2.lMax}</strong> /{' '}
              {g2.l95.toFixed(1)}
            </span>
          </div>
        </div>

        {/* KPI 3: Utilisasi Gate */}
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/95 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>3. Utilisasi Gate (ρ Murni Loket)</span>
            <Gauge className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-300">
              {snapshot.avgUtilizationPct.toFixed(2)}%
            </span>
            <span className="text-[11px] text-slate-400">rata-rata</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-300">
            <span>
              Gate 1: <strong className="text-sky-300">{g1.utilizationPct.toFixed(1)}%</strong>
            </span>
            <span>
              Gate 2:{' '}
              <strong className="text-emerald-300">{g2.utilizationPct.toFixed(1)}%</strong>
            </span>
          </div>
        </div>

        {/* KPI 4: Spillover Rate */}
        <div className="rounded-2xl border border-rose-500/30 bg-slate-900/95 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>4. Spillover Rate (L-Shape)</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-rose-300">
              {snapshot.spilloverRatePct.toFixed(2)}%
            </span>
            <span className="font-mono text-xs text-slate-400">
              ({snapshot.totalSpillover}/{snapshot.totalMotorDatang})
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-300">
            <span>
              Spill G1: <strong className="text-amber-300">{g1.spilloverCount}</strong>
            </span>
            <span>
              Spill G2: <strong className="text-amber-300">{g2.spilloverCount}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Queue Timeline + Formula Validation */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-lg xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Grafik Timeline Panjang Antrean (Snapshot per 1 Detik: 0–3000s)
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Gate 1
              </span>
              <span className="flex items-center gap-1 text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Gate 2
              </span>
              <span className="flex items-center gap-1 text-rose-300">
                <span className="inline-block w-3 border-t-2 border-dashed border-rose-400" />{' '}
                Batas Lurus ({BUFFER_LURUS})
              </span>
            </div>
          </div>

          <InteractiveQueueTimelineChart timeline={snapshot.timeline} />
        </div>

        {/* Formula & Parameter Validation Summary */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-lg xl:col-span-5">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <BookCheck className="h-4 w-4 text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Validasi Rumus &amp; Parameter (Baseline SimPy-Parity)
            </h3>
          </div>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="font-semibold text-cyan-300">
                1. Inter-Arrival Time (IAT)
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-200">
                IAT = {IAT_SHIFT_SEC.toFixed(1)} + (-{IAT_EXP_MEAN_SEC} × ln(1 - u))
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Shifted Exponential (μ ≈ 10.6415 dtk), u ∈ (0, 1) via Mulberry32.
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="font-semibold text-emerald-300">
                2. Service Time Loket Karcis
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-200">
                S = exp({SERVICE_LOGNORMAL_MU} + {SERVICE_LOGNORMAL_SIGMA} × Z)
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Lognormal (μ ≈ 23.53 dtk), Z ~ N(0,1) via Box-Muller Transform.
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="font-semibold text-amber-300">
                3. Routing &amp; Spillover L-Shape (buffer_lurus = {BUFFER_LURUS})
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">
                Beban: <code className="text-cyan-300">load = queue + (busy ? 1 : 0)</code>{' '}
                (tie-breaker Gate 1). Jika <code className="text-amber-300">queue ≥ 9</code>,
                motor masuk Cabang A/B dengan penalti paralel{' '}
                <strong className="text-amber-300">+{MANEUVER_PENALTY_SECONDS}s</strong>{' '}
                sebelum masuk queue.
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              <div className="font-semibold text-rose-300">
                4. Pencatatan Wq &amp; Utilisasi ρ
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">
                <code className="text-rose-200">waktu_datang</code> dicatat tepat saat
                tiba (sebelum penalti +5s).{' '}
                <code className="text-rose-200">Wq = mulai_layanan - waktu_datang</code>.
                Utilisasi ρ hanya menghitung durasi layanan Lognormal (terklip ≤ 3000s).
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const InteractiveQueueTimelineChart: React.FC<{
  timeline: QueueTimelinePoint[];
}> = ({ timeline }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const w = 640;
  const h = 235;
  const padL = 36;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxY = Math.max(
    12,
    ...timeline.map((p) => Math.max(p.q1, p.q2))
  );

  // Downsample visually to ~300 points max so SVG stays blazing fast while preserving peaks
  const step = Math.max(1, Math.floor(timeline.length / 320));
  const sampled: QueueTimelinePoint[] = [];
  for (let i = 0; i < timeline.length; i += step) {
    // Keep local max in window to avoid hiding queue spikes
    let best = timeline[i];
    for (let j = i; j < Math.min(timeline.length, i + step); j++) {
      if (timeline[j].q1 + timeline[j].q2 > best.q1 + best.q2) {
        best = timeline[j];
      }
    }
    sampled.push(best);
  }
  if (timeline.length > 0 && sampled[sampled.length - 1] !== timeline[timeline.length - 1]) {
    sampled.push(timeline[timeline.length - 1]);
  }

  const xOf = (t: number) => padL + (t / SIM_DURATION_SECONDS) * plotW;
  const yOf = (val: number) => padT + plotH - (val / maxY) * plotH;

  const pathG1 = sampled
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.t).toFixed(1)} ${yOf(p.q1).toFixed(1)}`)
    .join(' ');
  const pathG2 = sampled
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.t).toFixed(1)} ${yOf(p.q2).toFixed(1)}`)
    .join(' ');

  const thresholdY = yOf(BUFFER_LURUS);
  const hoverPt =
    hoverIdx !== null && sampled[hoverIdx] ? sampled[hoverIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (sampled.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    const targetT = ((relX - padL) / plotW) * SIM_DURATION_SECONDS;
    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < sampled.length; i++) {
      const d = Math.abs(sampled[i].t - targetT);
      if (d < bestDist) {
        bestDist = d;
        nearest = i;
      }
    }
    setHoverIdx(nearest);
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full cursor-crosshair select-none overflow-visible"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Y-axis Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const val = Math.round(maxY * frac);
          const y = yOf(val);
          return (
            <g key={frac}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="rgba(51, 65, 85, 0.45)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 7}
                y={y + 3}
                textAnchor="end"
                fill="#94a3b8"
                fontSize="9.5"
                fontFamily="monospace"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* X-axis Ticks */}
        {[0, 600, 1200, 1800, 2400, 3000].map((tTick) => (
          <text
            key={tTick}
            x={xOf(tTick)}
            y={h - 6}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="9.5"
            fontFamily="monospace"
          >
            {tTick}s
          </text>
        ))}

        {/* Horizontal dashed threshold line at buffer_lurus = 9 */}
        <line
          x1={padL}
          y1={thresholdY}
          x2={w - padR}
          y2={thresholdY}
          stroke="#fb7185"
          strokeWidth="1.8"
          strokeDasharray="6 4"
        />
        <text
          x={w - padR - 4}
          y={thresholdY - 5}
          textAnchor="end"
          fill="#fda4af"
          fontSize="9.5"
          fontWeight="700"
          fontFamily="monospace"
        >
          buffer_lurus = 9
        </text>

        {/* Queue Lines */}
        {sampled.length > 0 && (
          <>
            <path d={pathG1} fill="none" stroke="#38bdf8" strokeWidth="1.8" />
            <path d={pathG2} fill="none" stroke="#34d399" strokeWidth="1.8" />
          </>
        )}

        {/* Hover Crosshair */}
        {hoverPt && (
          <g>
            <line
              x1={xOf(hoverPt.t)}
              y1={padT}
              x2={xOf(hoverPt.t)}
              y2={padT + plotH}
              stroke="rgba(226, 232, 240, 0.5)"
              strokeDasharray="3 3"
            />
            <circle
              cx={xOf(hoverPt.t)}
              cy={yOf(hoverPt.q1)}
              r="4"
              fill="#38bdf8"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <circle
              cx={xOf(hoverPt.t)}
              cy={yOf(hoverPt.q2)}
              r="4"
              fill="#34d399"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>

      {hoverPt && (
        <div className="mt-1 flex flex-wrap items-center justify-between rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-1.5 font-mono text-[11px] text-slate-200">
          <span>
            t = <strong className="text-cyan-300">{hoverPt.t}s</strong>
          </span>
          <span>
            Antrean Gate 1: <strong className="text-sky-300">{hoverPt.q1}</strong>
          </span>
          <span>
            Antrean Gate 2: <strong className="text-emerald-300">{hoverPt.q2}</strong>
          </span>
          <span>
            Total Antrean: <strong className="text-amber-300">{hoverPt.qTot}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
