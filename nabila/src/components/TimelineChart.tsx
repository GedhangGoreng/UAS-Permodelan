import React from 'react';
import { BUFFER_LURUS, SIM_DURATION_SEC } from '../simulation/engine';
import { NABILA_BENCHMARK } from '../simulation/layout';
import { QueueSnapshot, SimulationMetrics } from '../simulation/types';
import { Activity, BarChart3, CheckCircle2, Gauge } from 'lucide-react';

interface TimelineChartProps {
  snapshots: QueueSnapshot[];
  metrics: SimulationMetrics;
}

export const TimelineChart: React.FC<TimelineChartProps> = ({ snapshots, metrics }) => {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Queue Length Timeline (with buffer_lurus = 9 line) */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 xl:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Timeline Panjang Antrean Gate 1, Gate 2, Gate 3 (Snapshot / 1 detik)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-cyan-400" /> Gate 1
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Gate 2
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-purple-400" /> Gate 3
            </span>
            <span className="flex items-center gap-1 text-rose-300">
              <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-rose-400" /> buffer_lurus = 9
            </span>
          </div>
        </div>

        <QueueTimelineSvg snapshots={snapshots} />
      </div>

      {/* Per-Gate Load Distribution, Utilization & Benchmark */}
      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                Distribusi Beban Masuk, Utilisasi (ρ), Lmax &amp; L95
              </h3>
            </div>
          </div>

          <div className="space-y-3">
            {metrics.gates.map((g, idx) => {
              const sharePct =
                metrics.totalMotorDatang > 0
                  ? (g.enteredCount / metrics.totalMotorDatang) * 100
                  : 0;
              const colors = ['bg-cyan-500', 'bg-amber-500', 'bg-purple-500'];
              return (
                <div key={g.name} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-100">{g.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          g.busy
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {g.busy ? 'BUSY' : 'IDLE'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-300">
                      Masuk: <strong className="text-white">{g.enteredCount}</strong> ({sharePct.toFixed(1)}%) ·
                      Keluar: <strong className="text-emerald-300">{g.servedCount}</strong>
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${colors[idx]}`}
                      style={{ width: `${Math.min(100, g.utilizationPct)}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
                    <span>
                      ρ = <strong className="text-white">{g.utilizationPct.toFixed(2)}%</strong>
                    </span>
                    <span>
                      Lmax = <strong className="text-white">{g.lMax}</strong> · L95 ={' '}
                      <strong className="text-cyan-300">{g.l95.toFixed(1)}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Benchmark Reference Card */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 text-xs">
          <div className="mb-1.5 flex items-center gap-2 font-semibold text-sky-300">
            <CheckCircle2 className="h-4 w-4" />
            <span>Catatan Benchmark Verifikasi (Single Run Referensi Nabila)</span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div className="rounded bg-slate-950/70 p-2">
              <div className="text-[10px] text-slate-400">Referensi Nabila (1 Run)</div>
              <div className="mt-0.5 text-slate-200">
                Masuk: <strong>{NABILA_BENCHMARK.totalMasuk}</strong> · Keluar:{' '}
                <strong>{NABILA_BENCHMARK.totalKeluar}</strong>
              </div>
              <div className="text-slate-400">
                G1: {NABILA_BENCHMARK.g1Masuk} · G2: {NABILA_BENCHMARK.g2Masuk} · G3: {NABILA_BENCHMARK.g3Masuk}
              </div>
            </div>
            <div className="rounded bg-slate-950/70 p-2">
              <div className="text-[10px] text-slate-400">Run Saat Ini (Seed {metrics.seed})</div>
              <div className="mt-0.5 text-cyan-200">
                Masuk: <strong>{metrics.totalMotorDatang}</strong> · Keluar:{' '}
                <strong>{metrics.totalMotorKeluar}</strong>
              </div>
              <div className="text-slate-300">
                G1: {metrics.gates[0].enteredCount} · G2: {metrics.gates[1].enteredCount} · G3:{' '}
                {metrics.gates[2].enteredCount}
              </div>
            </div>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-slate-400">
            <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              Routing prioritas <code className="text-slate-200">load1 ≤ load2 ≤ load3</code> secara alami
              mengarahkan beban berjenjang ke Gate 1 &gt; Gate 2 &gt; Gate 3 tanpa jockeying.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
};

const QueueTimelineSvg: React.FC<{ snapshots: QueueSnapshot[] }> = ({ snapshots }) => {
  const w = 640;
  const h = 265;
  const pad = { l: 34, r: 16, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;

  // Downsample visually to <= 300 points for crisp, fast SVG rendering
  const step = Math.max(1, Math.floor(snapshots.length / 300));
  const pts = snapshots.filter((_, i) => i % step === 0 || i === snapshots.length - 1);

  const maxQueueObserved = Math.max(
    11,
    ...pts.map((p) => Math.max(p.q1, p.q2, p.q3))
  );

  const toX = (t: number) => pad.l + (t / SIM_DURATION_SEC) * innerW;
  const toY = (v: number) => pad.t + innerH - (v / maxQueueObserved) * innerH;

  const buildPath = (getter: (s: QueueSnapshot) => number) =>
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.time).toFixed(1)} ${toY(getter(p)).toFixed(1)}`).join(' ');

  const bufferY = toY(BUFFER_LURUS);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full rounded-lg bg-slate-950/75">
      {/* Y grid */}
      {[0, 3, 6, 9, 12, 15].filter((v) => v <= maxQueueObserved).map((v) => {
        const y = toY(v);
        return (
          <g key={v}>
            <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="#1e293b" strokeWidth={1} />
            <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b">
              {v}
            </text>
          </g>
        );
      })}

      {/* X grid (every 10 minutes = 600s) */}
      {[0, 600, 1200, 1800, 2400, 3000].map((t) => {
        const x = toX(t);
        return (
          <g key={t}>
            <line x1={x} y1={pad.t} x2={x} y2={h - pad.b} stroke="#1e293b" strokeWidth={0.8} />
            <text x={x} y={h - 8} textAnchor="middle" fontSize="9.5" fill="#64748b">
              {t}s ({t / 60}m)
            </text>
          </g>
        );
      })}

      {/* Horizontal threshold buffer_lurus = 9 */}
      <line
        x1={pad.l}
        y1={bufferY}
        x2={w - pad.r}
        y2={bufferY}
        stroke="#fb7185"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <text x={w - pad.r - 4} y={bufferY - 5} textAnchor="end" fontSize="9" fill="#fda4af" fontWeight="700">
        Batas Lurus = 9 motor (L-Shape ≥ 9)
      </text>

      {pts.length >= 2 ? (
        <>
          <path d={buildPath((s) => s.q3)} fill="none" stroke="#c084fc" strokeWidth={1.6} opacity={0.9} />
          <path d={buildPath((s) => s.q2)} fill="none" stroke="#fbbf24" strokeWidth={1.7} opacity={0.9} />
          <path d={buildPath((s) => s.q1)} fill="none" stroke="#22d3ee" strokeWidth={1.9} />
        </>
      ) : (
        <text x={w / 2} y={h / 2} textAnchor="middle" fontSize="11" fill="#64748b">
          Jalankan simulasi untuk merekam snapshot antrean per 1 detik...
        </text>
      )}
    </svg>
  );
};
