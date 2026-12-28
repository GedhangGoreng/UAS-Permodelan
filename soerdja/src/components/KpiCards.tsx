import React from 'react';
import { AlertTriangle, Clock, Gauge, Layers } from 'lucide-react';
import type { SimulationKpis } from '../sim/types';

interface KpiCardsProps {
  kpis: SimulationKpis;
  bufferLurus: number;
  currentTime: number;
}

export const KpiCards: React.FC<KpiCardsProps> = ({
  kpis,
  bufferLurus,
  currentTime,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* KPI 1: Rata-rata Waktu Tunggu (Wq) */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            1. Waktu Tunggu (Wq)
          </span>
          <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400">
            <Clock className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-3xl font-bold tracking-tight text-white tabular-nums">
            {kpis.avgWqSeconds.toFixed(2)}
          </span>
          <span className="text-sm font-medium text-cyan-300">detik</span>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 tabular-nums border-t border-slate-800/80 pt-2">
          <span>Max Wq: {kpis.maxWqSeconds.toFixed(1)}s</span>
          <span>Dilayani: {kpis.totalMotorMulaiDilayani} mtr</span>
        </div>
      </div>

      {/* KPI 2: Lmax & L95 */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            2. Antrean Lmax &amp; L95
          </span>
          <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
            <Layers className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-3 tabular-nums">
          <div>
            <span className="text-3xl font-bold tracking-tight text-white">
              {kpis.lMaxTotal}
            </span>
            <span className="ml-1 text-xs text-slate-400">Lmax</span>
          </div>
          <span className="text-slate-600">/</span>
          <div>
            <span className="text-2xl font-bold tracking-tight text-indigo-300">
              {kpis.l95Total.toFixed(1)}
            </span>
            <span className="ml-1 text-xs text-slate-400">L95</span>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 tabular-nums border-t border-slate-800/80 pt-2">
          <span>
            G1: {kpis.lMaxGate1} / {kpis.l95Gate1.toFixed(1)}
          </span>
          <span>
            G2: {kpis.lMaxGate2} / {kpis.l95Gate2.toFixed(1)}
          </span>
        </div>
      </div>

      {/* KPI 3: Utilisasi Gate 1 & Gate 2 */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            3. Utilisasi Gate (&rho;)
          </span>
          <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
            <Gauge className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2 tabular-nums">
          <span className="text-3xl font-bold tracking-tight text-white">
            {kpis.utilAvgPct.toFixed(1)}%
          </span>
          <span className="text-xs text-emerald-300">rata-rata</span>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 tabular-nums border-t border-slate-800/80 pt-2">
          <span>Gate 1: {kpis.utilGate1Pct.toFixed(1)}%</span>
          <span>Gate 2: {kpis.utilGate2Pct.toFixed(1)}%</span>
        </div>
      </div>

      {/* KPI 4: Spillover Rate (L-Shape) */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            4. Spillover L-Shape
          </span>
          <span
            className={`p-1.5 rounded-lg ${
              kpis.spilloverRatePct > 0
                ? 'bg-amber-500/15 text-amber-400'
                : 'bg-emerald-500/10 text-emerald-400'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2 tabular-nums">
          <span
            className={`text-3xl font-bold tracking-tight ${
              kpis.spilloverRatePct > 0 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {kpis.spilloverRatePct.toFixed(2)}%
          </span>
          <span className="text-xs text-slate-400">
            (buf={bufferLurus})
          </span>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 tabular-nums border-t border-slate-800/80 pt-2">
          <span>
            {kpis.totalSpillover} / {kpis.totalMotorDatang} motor
          </span>
          <span>t = {currentTime.toFixed(0)}s</span>
        </div>
      </div>
    </div>
  );
};
