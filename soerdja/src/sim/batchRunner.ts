import { runDesSimulation } from './desEngine';
import { computeSummaryStat } from './prng';
import type {
  BatchReplicationRow,
  BatchSummaryResult,
  SimulationConfig,
} from './types';

/**
 * Menjalankan batch 30 replikasi independen (i = 0..29, seed = 42 + i)
 * secara instan tanpa animasi (headless) dalam hitungan milidetik.
 */
export function runBatchReplications(
  baseConfig: SimulationConfig,
  replications = 30,
  baseSeed = 42
): BatchSummaryResult {
  const t0 = performance.now();
  const rows: BatchReplicationRow[] = [];

  for (let i = 0; i < replications; i++) {
    const seed = baseSeed + i;
    const res = runDesSimulation(
      {
        ...baseConfig,
        seed,
      },
      { recordTrace: false }
    );
    const k = res.kpis;
    rows.push({
      i,
      seed,
      totalDatang: k.totalMotorDatang,
      totalDilayani: k.totalMotorMulaiDilayani,
      avgWq: k.avgWqSeconds,
      lMaxG1: k.lMaxGate1,
      lMaxG2: k.lMaxGate2,
      lMaxTotal: k.lMaxTotal,
      l95G1: k.l95Gate1,
      l95G2: k.l95Gate2,
      l95Total: k.l95Total,
      utilG1: k.utilGate1Pct,
      utilG2: k.utilGate2Pct,
      utilAvg: k.utilAvgPct,
      spilloverCount: k.totalSpillover,
      spilloverPct: k.spilloverRatePct,
    });
  }

  const elapsedMs = performance.now() - t0;

  return {
    bufferLurus: baseConfig.bufferLurus,
    replications,
    elapsedMs,
    rows,
    summary: {
      totalDatang: computeSummaryStat(
        'Total Motor Datang',
        'motor',
        rows.map((r) => r.totalDatang)
      ),
      avgWq: computeSummaryStat(
        'Rata-rata Waktu Tunggu (Wq)',
        'detik',
        rows.map((r) => r.avgWq)
      ),
      lMaxTotal: computeSummaryStat(
        'Panjang Antrean Maksimum Total (Lmax)',
        'motor',
        rows.map((r) => r.lMaxTotal)
      ),
      l95Total: computeSummaryStat(
        'Persentil ke-95 Antrean Total (L95)',
        'motor',
        rows.map((r) => r.l95Total)
      ),
      lMaxG1: computeSummaryStat(
        'Lmax Gate 1',
        'motor',
        rows.map((r) => r.lMaxG1)
      ),
      lMaxG2: computeSummaryStat(
        'Lmax Gate 2',
        'motor',
        rows.map((r) => r.lMaxG2)
      ),
      l95G1: computeSummaryStat(
        'L95 Gate 1',
        'motor',
        rows.map((r) => r.l95G1)
      ),
      l95G2: computeSummaryStat(
        'L95 Gate 2',
        'motor',
        rows.map((r) => r.l95G2)
      ),
      utilG1: computeSummaryStat(
        'Utilisasi Gate 1',
        '%',
        rows.map((r) => r.utilG1)
      ),
      utilG2: computeSummaryStat(
        'Utilisasi Gate 2',
        '%',
        rows.map((r) => r.utilG2)
      ),
      utilAvg: computeSummaryStat(
        'Utilisasi Rata-rata (G1 & G2)',
        '%',
        rows.map((r) => r.utilAvg)
      ),
      spilloverPct: computeSummaryStat(
        'Spillover Rate (L-Shape)',
        '%',
        rows.map((r) => r.spilloverPct)
      ),
    },
  };
}

/**
 * Menghasilkan konten CSV untuk verifikasi langsung dengan output SimPy.
 */
export function batchResultToCsv(batch: BatchSummaryResult): string {
  const headers = [
    'i',
    'Seed',
    'Buffer_Lurus',
    'Total_Datang',
    'Total_Mulai_Dilayani',
    'Wq_Mean_s',
    'Lmax_G1',
    'Lmax_G2',
    'Lmax_Total',
    'L95_G1',
    'L95_G2',
    'L95_Total',
    'Util_G1_pct',
    'Util_G2_pct',
    'Util_Avg_pct',
    'Spillover_Count',
    'Spillover_Pct',
  ];

  const lines = [headers.join(',')];
  for (const r of batch.rows) {
    lines.push(
      [
        r.i,
        r.seed,
        batch.bufferLurus,
        r.totalDatang,
        r.totalDilayani,
        r.avgWq.toFixed(4),
        r.lMaxG1,
        r.lMaxG2,
        r.lMaxTotal,
        r.l95G1.toFixed(4),
        r.l95G2.toFixed(4),
        r.l95Total.toFixed(4),
        r.utilG1.toFixed(4),
        r.utilG2.toFixed(4),
        r.utilAvg.toFixed(4),
        r.spilloverCount,
        r.spilloverPct.toFixed(4),
      ].join(',')
    );
  }
  return lines.join('\n');
}
