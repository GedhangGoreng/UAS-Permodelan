import React, { useState } from 'react';
import { BarChart3, Download, PlayCircle, CheckCircle2 } from 'lucide-react';
import {
  BatchReplicationSummary,
  runBatch30Replications,
} from '../des/engine';
import { AggregateStats } from '../des/types';

export const MonteCarloPanel: React.FC = () => {
  const [batch, setBatch] = useState<BatchReplicationSummary | null>(null);

  const handleRunBatch = () => {
    const res = runBatch30Replications();
    setBatch(res);
  };

  const handleExportCsv = () => {
    if (!batch) return;
    const header =
      'i,Seed,Total_Datang,Dilayani_Mulai,Wq_Detik,Lmax_G1,Lmax_G2,Lmax_Tot,L95_G1,L95_G2,L95_Tot,Util_G1_Pct,Util_G2_Pct,Util_Avg_Pct,Spillover_Count,Spillover_Pct\n';
    const rows = batch.results
      .map((r) =>
        [
          r.i,
          r.seed,
          r.totalDatang,
          r.totalDilayaniMulai,
          r.wqMean.toFixed(4),
          r.lMaxG1,
          r.lMaxG2,
          r.lMaxTot,
          r.l95G1.toFixed(2),
          r.l95G2.toFixed(2),
          r.l95Tot.toFixed(2),
          r.utilG1Pct.toFixed(3),
          r.utilG2Pct.toFixed(3),
          r.utilAvgPct.toFixed(3),
          r.spilloverCount,
          r.spilloverPct.toFixed(3),
        ].join(',')
      )
      .join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'triguna_baseline_30_replikasi_seed42_71.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const summaryItems: { label: string; unit: string; stats: AggregateStats }[] =
    batch
      ? [
          { label: 'Rata-rata Waktu Tunggu (Wq)', unit: 'dtk', stats: batch.summary.wq },
          { label: 'Panjang Antrean Maks (Lmax Tot)', unit: 'mtr', stats: batch.summary.lMaxTot },
          { label: 'Persentil ke-95 (L95 Tot)', unit: 'mtr', stats: batch.summary.l95Tot },
          { label: 'Utilisasi Gate 1 (ρ1)', unit: '%', stats: batch.summary.utilG1 },
          { label: 'Utilisasi Gate 2 (ρ2)', unit: '%', stats: batch.summary.utilG2 },
          { label: 'Utilisasi Rata-rata (ρ)', unit: '%', stats: batch.summary.utilAvg },
          { label: 'Spillover Rate (L-Shape)', unit: '%', stats: batch.summary.spilloverPct },
          { label: 'Total Motor Datang', unit: 'mtr', stats: batch.summary.totalDatang },
        ]
      : [];

  return (
    <div className="space-y-4">
      {/* Batch Control Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-400">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Batch Eksperimen 30 Replikasi Deterministik (Seed 42 s.d. 71)
            </h2>
            <p className="text-xs text-slate-400">
              Menjalankan 30 simulasi independen masing-masing 3.000 detik (i = 0..29,
              seed = 42 + i) secara instan untuk validasi statistik.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRunBatch}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-400"
          >
            <PlayCircle className="h-4 w-4" />
            Jalankan 30 Replikasi
          </button>

          {batch && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {batch ? (
        <>
          {/* Summary Stats Table (Mean, Std Dev, Min, Max, 95% CI) */}
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Ringkasan Statistik 30 Replikasi (t₀.₀₂₅,₂₉ = 2.0452 untuk 95% CI)
              </span>
              <span className="font-mono text-[11px] text-emerald-300">
                Waktu Eksekusi Batch: {batch.runtimeMs.toFixed(1)} ms
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/75 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">KPI Wajib</th>
                    <th className="px-3 py-2.5 text-right">Mean</th>
                    <th className="px-3 py-2.5 text-right">± 95% CI</th>
                    <th className="px-3 py-2.5 text-right">Std Dev</th>
                    <th className="px-3 py-2.5 text-right">Min</th>
                    <th className="px-4 py-2.5 text-right">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {summaryItems.map((item) => (
                    <tr key={item.label} className="hover:bg-slate-800/30">
                      <td className="px-4 py-2 font-semibold text-slate-100">
                        {item.label}{' '}
                        <span className="font-normal text-slate-400">
                          ({item.unit})
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-cyan-300">
                        {item.stats.mean.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-amber-300">
                        ± {item.stats.ci95HalfWidth.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-300">
                        {item.stats.stdDev.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-400">
                        {item.stats.min.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-slate-400">
                        {item.stats.max.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Complete 30-Row Replications Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-lg">
            <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200">
              Tabel Lengkap 30 Replikasi (Seed 42–71)
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2">i</th>
                    <th className="px-3 py-2">Seed</th>
                    <th className="px-3 py-2 text-right">Total Datang</th>
                    <th className="px-3 py-2 text-right">Wq (s)</th>
                    <th className="px-3 py-2 text-right">Lmax (G1/G2/Tot)</th>
                    <th className="px-3 py-2 text-right">L95 (G1/G2/Tot)</th>
                    <th className="px-3 py-2 text-right">Util G1 (%)</th>
                    <th className="px-3 py-2 text-right">Util G2 (%)</th>
                    <th className="px-3 py-2 text-right">Spillover</th>
                    <th className="px-3 py-2 text-right">Spillover (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {batch.results.map((r) => (
                    <tr key={r.i} className="hover:bg-slate-800/35">
                      <td className="px-3 py-1.5 text-slate-400">{r.i}</td>
                      <td className="px-3 py-1.5 font-semibold text-cyan-300">
                        {r.seed}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-200">
                        {r.totalDatang}
                      </td>
                      <td className="px-3 py-1.5 text-right text-amber-300">
                        {r.wqMean.toFixed(2)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-200">
                        {r.lMaxG1} / {r.lMaxG2} /{' '}
                        <strong className="text-cyan-300">{r.lMaxTot}</strong>
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-300">
                        {r.l95G1.toFixed(1)} / {r.l95G2.toFixed(1)} /{' '}
                        <strong className="text-sky-300">{r.l95Tot.toFixed(1)}</strong>
                      </td>
                      <td className="px-3 py-1.5 text-right text-sky-300">
                        {r.utilG1Pct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-1.5 text-right text-emerald-300">
                        {r.utilG2Pct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-1.5 text-right text-rose-300">
                        {r.spilloverCount}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-rose-300">
                        {r.spilloverPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-xs text-slate-400">
          Klik tombol <strong>Jalankan 30 Replikasi</strong> untuk menghitung
          statistik agregat (Mean, Std Dev, Min, Max, 95% CI) dan tabel lengkap seed
          42–71 siap Export CSV.
        </div>
      )}
    </div>
  );
};
