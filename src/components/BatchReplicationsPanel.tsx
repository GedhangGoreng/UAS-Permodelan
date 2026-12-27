import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  BarChart3,
  Download,
  GitCompare,
  Play,
} from 'lucide-react';
import { batchResultToCsv, runBatchReplications } from '../sim/batchRunner';
import type {
  BatchSummaryResult,
  SimulationConfig,
  SummaryStatMetric,
} from '../sim/types';

interface BatchReplicationsPanelProps {
  config: SimulationConfig;
  batchResult: BatchSummaryResult | null;
  onRunBatch: () => void;
}

const StatCard: React.FC<{ stat: SummaryStatMetric; accent: string }> = ({
  stat,
  accent,
}) => (
  <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 tabular-nums">
    <div className="text-xs font-medium text-slate-400">{stat.label}</div>
    <div className={`mt-1.5 text-2xl font-bold ${accent}`}>
      {stat.mean.toFixed(2)}{' '}
      <span className="text-xs font-normal text-slate-400">{stat.unit}</span>
    </div>
    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 border-t border-slate-800/80 pt-2">
      <span>SD: {stat.stdDev.toFixed(2)}</span>
      <span>
        Min/Max: {stat.min.toFixed(1)} / {stat.max.toFixed(1)}
      </span>
      <span className="col-span-2 text-slate-300">
        95% CI: [{stat.ci95Lower.toFixed(2)}, {stat.ci95Upper.toFixed(2)}]
      </span>
    </div>
  </div>
);

export const BatchReplicationsPanel: React.FC<BatchReplicationsPanelProps> = ({
  config,
  batchResult,
  onRunBatch,
}) => {
  const [chartMetric, setChartMetric] = useState<'wq' | 'spillover'>('wq');

  // Perbandingan langsung Common Random Numbers (CRN): Pindah Gate (13) vs Baseline (9)
  const crnComparison = useMemo(() => {
    if (!batchResult) return null;
    const pindah =
      config.bufferLurus === 13
        ? batchResult
        : runBatchReplications({ ...config, bufferLurus: 13 }, 30, 42);
    const baseline =
      config.bufferLurus === 9
        ? batchResult
        : runBatchReplications({ ...config, bufferLurus: 9 }, 30, 42);
    return { pindah, baseline };
  }, [batchResult, config]);

  const handleExportCsv = () => {
    if (!batchResult) return;
    const csv = batchResultToCsv(batchResult);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `simulasi_triguna_30rep_buf${batchResult.bufferLurus}_seed42-71.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Hitung tinggi maksimum chart distribusi 30 replikasi
  const maxBarVal = useMemo(() => {
    if (!batchResult) return 10;
    const vals = batchResult.rows.map((r) =>
      chartMetric === 'wq' ? r.avgWq : r.spilloverPct
    );
    const m = Math.max(...vals, 1);
    return m * 1.15;
  }, [batchResult, chartMetric]);

  return (
    <div className="space-y-6">
      {/* Header Aksi Batch */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
        <div>
          <h2 className="text-base font-bold text-white">
            Eksperimen Batch 30 Replikasi (Seed 42 – 71)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Parameter aktif:{' '}
            <span className="font-mono text-cyan-300">
              buffer_lurus = {config.bufferLurus} motor/gate
            </span>{' '}
            • Durasi = {config.durationSeconds}s (50 menit) • 2 Gate Karcis
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {batchResult && (
            <span className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 tabular-nums">
              30 replikasi selesai dalam {batchResult.elapsedMs.toFixed(1)} ms
            </span>
          )}
          <button
            onClick={onRunBatch}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4 py-2 transition cursor-pointer shadow-lg shadow-cyan-500/20"
          >
            <Play className="w-4 h-4 fill-current" />
            Jalankan 30 Replikasi
          </button>
          <button
            onClick={handleExportCsv}
            disabled={!batchResult}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-medium text-sm px-3.5 py-2 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {!batchResult ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
          Klik <strong className="text-cyan-300">Jalankan 30 Replikasi</strong>{' '}
          untuk menghitung statistik agregat (Mean, Std Dev, Min, Max, 95% CI)
          untuk Seed 42–71 secara instan (&lt; 1 detik).
        </div>
      ) : (
        <>
          {/* Kartu Ringkasan Statistik Across 30 Replikasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            <StatCard stat={batchResult.summary.avgWq} accent="text-cyan-300" />
            <StatCard
              stat={batchResult.summary.lMaxTotal}
              accent="text-indigo-300"
            />
            <StatCard
              stat={batchResult.summary.l95Total}
              accent="text-violet-300"
            />
            <StatCard
              stat={batchResult.summary.utilAvg}
              accent="text-emerald-300"
            />
            <StatCard
              stat={batchResult.summary.spilloverPct}
              accent="text-amber-300"
            />
          </div>

          {/* Detail Gate 1 vs Gate 2 Breakdown + Perbandingan CRN Pindah Gate (13) vs Baseline (9) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Perbandingan CRN Pindah Gate (13) vs Baseline (9) */}
            {crnComparison && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <GitCompare className="w-4 h-4 text-cyan-400" />
                    Perbandingan CRN (30 Seed Sama: 42–71)
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Pindah Gate (13) vs Baseline (9)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-2">KPI (Mean &plusmn; 95% CI)</th>
                        <th className="py-2 px-2">Baseline (9/gate)</th>
                        <th className="py-2 px-2 text-cyan-300">
                          Pindah Gate (13/gate)
                        </th>
                        <th className="py-2 pl-2 text-right">Selisih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-200">
                      <tr>
                        <td className="py-2 pr-2 font-medium">
                          Spillover Rate (%)
                        </td>
                        <td className="py-2 px-2 text-amber-300">
                          {crnComparison.baseline.summary.spilloverPct.mean.toFixed(2)}%
                        </td>
                        <td className="py-2 px-2 text-emerald-300 font-semibold">
                          {crnComparison.pindah.summary.spilloverPct.mean.toFixed(2)}%
                        </td>
                        <td className="py-2 pl-2 text-right text-emerald-400 font-semibold">
                          <span className="inline-flex items-center gap-0.5">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            {(
                              crnComparison.pindah.summary.spilloverPct.mean -
                              crnComparison.baseline.summary.spilloverPct.mean
                            ).toFixed(2)}
                            % pt
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">
                          Waktu Tunggu Wq (s)
                        </td>
                        <td className="py-2 px-2">
                          {crnComparison.baseline.summary.avgWq.mean.toFixed(2)}s
                        </td>
                        <td className="py-2 px-2 text-cyan-300 font-semibold">
                          {crnComparison.pindah.summary.avgWq.mean.toFixed(2)}s
                        </td>
                        <td className="py-2 pl-2 text-right text-emerald-400 font-semibold">
                          {(
                            crnComparison.pindah.summary.avgWq.mean -
                            crnComparison.baseline.summary.avgWq.mean
                          ).toFixed(2)}
                          s
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">
                          Lmax / L95 Total
                        </td>
                        <td className="py-2 px-2">
                          {crnComparison.baseline.summary.lMaxTotal.mean.toFixed(1)} /{' '}
                          {crnComparison.baseline.summary.l95Total.mean.toFixed(1)}
                        </td>
                        <td className="py-2 px-2 text-cyan-300">
                          {crnComparison.pindah.summary.lMaxTotal.mean.toFixed(1)} /{' '}
                          {crnComparison.pindah.summary.l95Total.mean.toFixed(1)}
                        </td>
                        <td className="py-2 pl-2 text-right text-slate-400">
                          &Delta;{' '}
                          {(
                            crnComparison.pindah.summary.l95Total.mean -
                            crnComparison.baseline.summary.l95Total.mean
                          ).toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">
                          Utilisasi G1 / G2 (%)
                        </td>
                        <td className="py-2 px-2">
                          {crnComparison.baseline.summary.utilG1.mean.toFixed(1)}% /{' '}
                          {crnComparison.baseline.summary.utilG2.mean.toFixed(1)}%
                        </td>
                        <td className="py-2 px-2 text-cyan-300">
                          {crnComparison.pindah.summary.utilG1.mean.toFixed(1)}% /{' '}
                          {crnComparison.pindah.summary.utilG2.mean.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-2 text-right text-slate-400">
                          Murni Lognormal
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Grafik Bar Distribusi 30 Replikasi */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <BarChart3 className="w-4 h-4 text-indigo-400" />
                  Distribusi per Replikasi (i = 0..29)
                </div>
                <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
                  <button
                    onClick={() => setChartMetric('wq')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      chartMetric === 'wq'
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Wq (detik)
                  </button>
                  <button
                    onClick={() => setChartMetric('spillover')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      chartMetric === 'spillover'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Spillover (%)
                  </button>
                </div>
              </div>

              <svg viewBox="0 0 640 185" className="w-full h-auto">
                <line
                  x1={36}
                  y1={145}
                  x2={628}
                  y2={145}
                  stroke="#334155"
                  strokeWidth={1}
                />
                {/* Garis rata-rata */}
                {(() => {
                  const meanVal =
                    chartMetric === 'wq'
                      ? batchResult.summary.avgWq.mean
                      : batchResult.summary.spilloverPct.mean;
                  const my = 145 - (meanVal / maxBarVal) * 125;
                  return (
                    <g>
                      <line
                        x1={36}
                        y1={my}
                        x2={628}
                        y2={my}
                        stroke="#facc15"
                        strokeWidth={1.2}
                        strokeDasharray="4 3"
                      />
                      <text
                        x={625}
                        y={Math.max(12, my - 4)}
                        textAnchor="end"
                        className="fill-yellow-300 text-[9px] tabular-nums"
                      >
                        Mean: {meanVal.toFixed(2)}
                        {chartMetric === 'wq' ? 's' : '%'}
                      </text>
                    </g>
                  );
                })()}

                {batchResult.rows.map((r, idx) => {
                  const val = chartMetric === 'wq' ? r.avgWq : r.spilloverPct;
                  const barH = Math.max(2, (val / maxBarVal) * 125);
                  const bw = 14;
                  const bx = 40 + idx * 19.6;
                  const by = 145 - barH;
                  return (
                    <g key={r.seed}>
                      <title>
                        {`i=${r.i}, Seed=${r.seed}: ${val.toFixed(2)}${
                          chartMetric === 'wq' ? 's' : '%'
                        }`}
                      </title>
                      <rect
                        x={bx}
                        y={by}
                        width={bw}
                        height={barH}
                        rx={2}
                        fill={chartMetric === 'wq' ? '#22d3ee' : '#f59e0b'}
                        fillOpacity={0.85}
                      />
                      {idx % 5 === 0 && (
                        <text
                          x={bx + bw / 2}
                          y={162}
                          textAnchor="middle"
                          className="fill-slate-400 text-[9px] tabular-nums"
                        >
                          {r.seed}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={330}
                  y={178}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9.5px]"
                >
                  Seed Replikasi (42 – 71)
                </text>
              </svg>
            </div>
          </div>

          {/* Tabel Lengkap 30 Baris */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-lg">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Tabel Lengkap 30 Replikasi (Sinkron Verifikasi SimPy)
              </h3>
              <span className="text-xs text-slate-400 tabular-nums">
                Buffer = {batchResult.bufferLurus} motor/gate
              </span>
            </div>
            <div className="overflow-x-auto max-h-[440px]">
              <table className="w-full text-xs text-right tabular-nums">
                <thead className="bg-slate-950 text-slate-300 sticky top-0 z-10 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 text-left">i</th>
                    <th className="py-2.5 px-2 text-left">Seed</th>
                    <th className="py-2.5 px-2">Datang</th>
                    <th className="py-2.5 px-2 text-cyan-300">Wq (s)</th>
                    <th className="py-2.5 px-2">Lmax G1/G2/Tot</th>
                    <th className="py-2.5 px-2">L95 G1/G2/Tot</th>
                    <th className="py-2.5 px-2 text-emerald-300">Util G1 (%)</th>
                    <th className="py-2.5 px-2 text-emerald-300">Util G2 (%)</th>
                    <th className="py-2.5 px-2 text-amber-300">Spillover</th>
                    <th className="py-2.5 px-3 text-amber-300">Spillover (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-200">
                  {batchResult.rows.map((r) => (
                    <tr
                      key={r.seed}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-3 text-left text-slate-400">
                        {r.i}
                      </td>
                      <td className="py-2 px-2 text-left font-mono font-semibold text-white">
                        {r.seed}
                      </td>
                      <td className="py-2 px-2">{r.totalDatang}</td>
                      <td className="py-2 px-2 font-semibold text-cyan-300">
                        {r.avgWq.toFixed(2)}
                      </td>
                      <td className="py-2 px-2">
                        {r.lMaxG1} / {r.lMaxG2} /{' '}
                        <strong className="text-white">{r.lMaxTotal}</strong>
                      </td>
                      <td className="py-2 px-2">
                        {r.l95G1.toFixed(1)} / {r.l95G2.toFixed(1)} /{' '}
                        <strong className="text-indigo-300">
                          {r.l95Total.toFixed(1)}
                        </strong>
                      </td>
                      <td className="py-2 px-2">{r.utilG1.toFixed(2)}%</td>
                      <td className="py-2 px-2">{r.utilG2.toFixed(2)}%</td>
                      <td className="py-2 px-2">{r.spilloverCount}</td>
                      <td className="py-2 px-3 font-semibold text-amber-300">
                        {r.spilloverPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
