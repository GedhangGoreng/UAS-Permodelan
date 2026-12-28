import React from 'react';
import { Batch30Result, PenaltyMode, StatSummary } from '../simulation/types';
import { Download, FlaskConical, Play } from 'lucide-react';

interface Batch30PanelProps {
  penaltyMode: PenaltyMode;
  result: Batch30Result | null;
  onRunBatch: () => void;
}

export const Batch30Panel: React.FC<Batch30PanelProps> = ({
  penaltyMode,
  result,
  onRunBatch,
}) => {
  const exportCsv = () => {
    if (!result) return;
    const header = [
      'replikasi_i',
      'seed',
      'penalty_mode',
      'total_masuk',
      'total_keluar',
      'gate1_masuk',
      'gate2_masuk',
      'gate3_masuk',
      'avg_wq_detik',
      'lmax_g1',
      'lmax_g2',
      'lmax_g3',
      'lmax_total',
      'l95_g1',
      'l95_g2',
      'l95_g3',
      'l95_total',
      'util_g1_pct',
      'util_g2_pct',
      'util_g3_pct',
      'util_avg_pct',
      'total_spillover',
      'spillover_rate_pct',
    ].join(',');

    const lines = result.rows.map((r) =>
      [
        r.replicationIndex,
        r.seed,
        result.penaltyMode,
        r.totalMasuk,
        r.totalKeluar,
        r.g1Masuk,
        r.g2Masuk,
        r.g3Masuk,
        r.avgWq.toFixed(6),
        r.lMaxG1,
        r.lMaxG2,
        r.lMaxG3,
        r.lMaxTotal,
        r.l95G1.toFixed(4),
        r.l95G2.toFixed(4),
        r.l95G3.toFixed(4),
        r.l95Total.toFixed(4),
        r.utilG1.toFixed(4),
        r.utilG2.toFixed(4),
        r.utilG3.toFixed(4),
        r.utilAvg.toFixed(4),
        r.totalSpillover,
        r.spilloverRatePct.toFixed(4),
      ].join(',')
    );

    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triguna_3gate_30replikasi_${result.penaltyMode.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Batch 30 Replikasi Deterministik (i = 0..29 · Seed = 42..71)
            </h3>
            <p className="text-xs text-slate-400">
              Durasi 3.000 detik/replikasi · Mode Penalti +5.0s aktif:{' '}
              <span className="font-semibold text-amber-300">
                {penaltyMode === 'IN_DELAY'
                  ? 'Di Blok Delay Loket (Sesuai Nabila)'
                  : 'Travel Delay Sebelum Queue (Pembanding)'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRunBatch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
          >
            <Play className="h-3.5 w-3.5" /> Jalankan 30 Replikasi
          </button>

          {result && (
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV (Verifikasi SimPy)
            </button>
          )}
        </div>
      </div>

      {result && (
        <>
          {/* Summary Statistics Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Ringkasan Statistik 30 Replikasi (df = 29, t₀.₀₂₅ = 2.0452)
              </h4>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                Mode: {result.penaltyMode}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">KPI</th>
                    <th className="px-3 py-2 font-medium">Mean</th>
                    <th className="px-3 py-2 font-medium">Std Dev (s)</th>
                    <th className="px-3 py-2 font-medium">Min</th>
                    <th className="px-3 py-2 font-medium">Max</th>
                    <th className="pl-3 py-2 font-medium">95% Confidence Interval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                  <SummaryRow label="1. Rata-rata Waktu Tunggu (Wq)" unit="s" stat={result.summary.avgWq} />
                  <SummaryRow label="2a. Panjang Antrean Maksimum Total (Lmax)" unit="" stat={result.summary.lMaxTotal} />
                  <SummaryRow label="2b. Persentil ke-95 Antrean Total (L95)" unit="" stat={result.summary.l95Total} />
                  <SummaryRow label="3a. Utilisasi Rata-rata 3 Gate (ρ avg)" unit="%" stat={result.summary.utilAvg} />
                  <SummaryRow label="3b. Utilisasi Gate 1 (delay)" unit="%" stat={result.summary.utilG1} />
                  <SummaryRow label="3c. Utilisasi Gate 2 (delay1)" unit="%" stat={result.summary.utilG2} />
                  <SummaryRow label="3d. Utilisasi Gate 3 (delay2)" unit="%" stat={result.summary.utilG3} />
                  <SummaryRow label="4. Spillover Rate Antrean L" unit="%" stat={result.summary.spilloverRatePct} />
                  <SummaryRow label="Total Motor Masuk" unit="mtr" stat={result.summary.totalMasuk} />
                  <SummaryRow label="Total Motor Keluar" unit="mtr" stat={result.summary.totalKeluar} />
                </tbody>
              </table>
            </div>
          </div>

          {/* Full 30-row Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
            <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
              Tabel Lengkap 30 Replikasi (Seed 42 s.d. 71)
            </h4>
            <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-slate-950 text-slate-400">
                  <tr className="border-b border-slate-800">
                    <th className="px-2.5 py-2">i</th>
                    <th className="px-2.5 py-2">Seed</th>
                    <th className="px-2.5 py-2">Masuk</th>
                    <th className="px-2.5 py-2">Keluar</th>
                    <th className="px-2.5 py-2">G1 / G2 / G3</th>
                    <th className="px-2.5 py-2">Wq (s)</th>
                    <th className="px-2.5 py-2">Lmax Tot (G1/G2/G3)</th>
                    <th className="px-2.5 py-2">L95 Tot</th>
                    <th className="px-2.5 py-2">Util Avg (G1/G2/G3 %)</th>
                    <th className="px-2.5 py-2">Spillover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {result.rows.map((r) => (
                    <tr key={r.seed} className="hover:bg-slate-800/40">
                      <td className="px-2.5 py-1.5 text-slate-400">{r.replicationIndex}</td>
                      <td className="px-2.5 py-1.5 font-semibold text-cyan-300">{r.seed}</td>
                      <td className="px-2.5 py-1.5 text-white">{r.totalMasuk}</td>
                      <td className="px-2.5 py-1.5 text-emerald-300">{r.totalKeluar}</td>
                      <td className="px-2.5 py-1.5 text-slate-300">
                        {r.g1Masuk} / {r.g2Masuk} / {r.g3Masuk}
                      </td>
                      <td className="px-2.5 py-1.5 font-semibold text-amber-300">{r.avgWq.toFixed(2)}</td>
                      <td className="px-2.5 py-1.5 text-slate-200">
                        <strong>{r.lMaxTotal}</strong> ({r.lMaxG1}/{r.lMaxG2}/{r.lMaxG3})
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-200">{r.l95Total.toFixed(1)}</td>
                      <td className="px-2.5 py-1.5 text-slate-200">
                        <strong>{r.utilAvg.toFixed(1)}%</strong> ({r.utilG1.toFixed(0)}/{r.utilG2.toFixed(0)}/
                        {r.utilG3.toFixed(0)})
                      </td>
                      <td className="px-2.5 py-1.5 text-rose-300">
                        {r.totalSpillover} ({r.spilloverRatePct.toFixed(2)}%)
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

const SummaryRow: React.FC<{ label: string; unit: string; stat: StatSummary }> = ({
  label,
  unit,
  stat,
}) => (
  <tr className="hover:bg-slate-800/30">
    <td className="py-2 pr-3 font-sans font-medium text-slate-200">{label}</td>
    <td className="px-3 py-2 font-semibold text-white">
      {stat.mean.toFixed(3)} {unit}
    </td>
    <td className="px-3 py-2 text-slate-300">{stat.stdDev.toFixed(3)}</td>
    <td className="px-3 py-2 text-slate-400">{stat.min.toFixed(2)}</td>
    <td className="px-3 py-2 text-slate-400">{stat.max.toFixed(2)}</td>
    <td className="pl-3 py-2 text-purple-300">
      {stat.mean.toFixed(2)} ± {stat.ci95Half.toFixed(2)} [{stat.ci95Low.toFixed(2)}, {stat.ci95High.toFixed(2)}]
    </td>
  </tr>
);
