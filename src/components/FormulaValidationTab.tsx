import React from 'react';
import { BookOpen, CheckCircle2, Cpu, Terminal } from 'lucide-react';
import type { LoggedEvent, SimulationConfig } from '../sim/types';

interface FormulaValidationTabProps {
  config: SimulationConfig;
  recentEvents: LoggedEvent[];
  upcomingEvents: LoggedEvent[];
}

export const FormulaValidationTab: React.FC<FormulaValidationTabProps> = ({
  config,
  recentEvents,
  upcomingEvents,
}) => {
  const meanIat = config.iatShift + config.iatExpMean;
  const meanService = Math.exp(
    config.serviceLognormMu + (config.serviceLognormSigma ** 2) / 2
  );
  const theoreticalRho = (1 / meanIat) / (2 * (1 / meanService));

  return (
    <div className="space-y-6">
      {/* Bagian 1: Ringkasan Validasi Rumus & Parameter untuk Presentasi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center gap-2 text-cyan-300 font-semibold">
            <BookOpen className="w-5 h-5" />
            <h3>Validasi Distribusi Input &amp; Parameter Fisik</h3>
          </div>

          <div className="space-y-3 text-sm text-slate-300">
            <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
              <div className="font-semibold text-white">
                1. Inter-Arrival Time (IAT / Kedatangan Motor)
              </div>
              <div className="mt-1 font-mono text-xs text-cyan-300">
                IAT = 5.0 + (-5.6415 * Math.log(1 - u)), u ~ U(0, 1)
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Shifted Exponential(shift = 5.0s, scale = 5.6415s). Rata-rata
                teoritis = <span className="text-slate-200 font-mono">{meanIat.toFixed(4)}</span> detik
                (~{(3600 / meanIat).toFixed(1)} motor/jam).
              </p>
            </div>

            <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
              <div className="font-semibold text-white">
                2. Service Time (Loket Pembayaran Karcis)
              </div>
              <div className="mt-1 font-mono text-xs text-emerald-300">
                S = Math.exp(3.0356 + 0.4955 * z), z ~ N(0, 1) via Box-Muller
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Lognormal(&mu; = 3.0356, &sigma; = 0.4955, shift = 0). Rata-rata
                teoritis = exp(&mu; + &sigma;&sup2;/2) ={' '}
                <span className="text-slate-200 font-mono">{meanService.toFixed(3)}</span> detik.
                Estimasi utilisasi steady-state (&rho; = &lambda; / (2&mu;)) &approx;{' '}
                <span className="text-emerald-300 font-mono">
                  {(theoreticalRho * 100).toFixed(1)}%
                </span>
                .
              </p>
            </div>

            <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
              <div className="font-semibold text-white">
                3. Asumsi Relokasi Fisik (&ldquo;Pindah Gate&rdquo;) &amp; buffer_lurus
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                &ldquo;Pindah Gate&rdquo; adalah relokasi fisik pos gate agar
                antrean lurus lebih panjang dibanding baseline (9 motor/gate),{' '}
                <strong className="text-slate-200">bukan</strong> perilaku jockeying
                antar-antrean. Pengukuran panjang ruang lurus ~27,16 m dibagi
                estimasi panjang 1 motor (~2 m) menghasilkan kapasitas{' '}
                <span className="font-mono text-cyan-300">
                  buffer_lurus = {config.bufferLurus} motor/gate
                </span>
                .
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center gap-2 text-emerald-300 font-semibold">
            <CheckCircle2 className="w-5 h-5" />
            <h3>Urutan Logika DES &amp; Sinkronisasi SimPy</h3>
          </div>

          <ol className="space-y-2.5 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
            <li className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
              <strong className="text-white">Catat waktu_datang = now</strong>{' '}
              TEPAT saat motor tiba (sebelum cek penalti &amp; delay manuver).
            </li>
            <li className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
              <strong className="text-white">Routing Sekali Saat Datang:</strong>{' '}
              Hitung{' '}
              <code className="text-cyan-300">
                load = queue.length + (serverBusy ? 1 : 0)
              </code>
              . Pilih load terkecil; jika seri (<code className="text-cyan-300">load1 === load2</code>),
              prioritaskan <strong>Gate 1</strong>. Tidak ada jockeying setelah masuk jalur.
            </li>
            <li className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
              <strong className="text-white">Cek Antrean L-Shape &amp; Penalti +5s:</strong>{' '}
              Jika <code className="text-amber-300">queue.length &gt;= {config.bufferLurus}</code>,
              tandai <code className="text-amber-300">isLShape = true</code>, tambah{' '}
              <code className="text-amber-300">totalSpillover++</code>, lalu jalankan delay
              non-blocking <code className="text-amber-300">+5.0s</code> sebelum masuk{' '}
              <code className="text-cyan-300">queue</code>.
            </li>
            <li className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
              <strong className="text-white">Pencatatan Wq &amp; Utilisasi Murni:</strong>{' '}
              Saat loket kosong dan motor mulai dilayani, catat{' '}
              <code className="text-emerald-300">Wq = waktu_mulai_layanan - waktu_datang</code>{' '}
              (otomatis mencakup penalti +5s jika L-shape + tunggu queue). Utilisasi
              hanya menjumlah{' '}
              <code className="text-emerald-300">min(endTime, 3000) - startTime</code>{' '}
              dari <em>service_time</em> Lognormal tanpa penalti +5s.
            </li>
            <li className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
              <strong className="text-white">Lmax, L95, &amp; Seed Deterministik:</strong>{' '}
              Snapshot tiap detik <code className="text-indigo-300">t = 1..3000</code>,
              L95 dihitung dengan interpolasi linear standar (identik{' '}
              <code className="text-indigo-300">numpy.percentile(arr, 95)</code>), dan PRNG
              Mulberry32 dengan <code className="text-indigo-300">seed = 42 + i</code>.
            </li>
          </ol>
        </div>
      </div>

      {/* Bagian 2: Live Future Event List (FEL) & Event Trace Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-amber-300">
            <Cpu className="w-4 h-4" />
            Future Event List (FEL) — Event Mendatang (&gt; t sekarang)
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs font-mono">
            {upcomingEvents.length === 0 ? (
              <div className="text-slate-500 py-4 text-center">
                Tidak ada event tersisa hingga t = {config.durationSeconds}s.
              </div>
            ) : (
              upcomingEvents.map((ev) => (
                <div
                  key={`${ev.seq}-${ev.time}`}
                  className="flex items-center justify-between gap-2 rounded bg-slate-950/80 border border-slate-800/80 px-2.5 py-1.5"
                >
                  <span className="text-amber-300 tabular-nums shrink-0">
                    t={ev.time.toFixed(2)}s
                  </span>
                  <span className="text-slate-200 truncate">{ev.detail}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-cyan-300">
            <Terminal className="w-4 h-4" />
            Event Trace Log Terbaru (&le; t sekarang)
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs font-mono">
            {recentEvents.length === 0 ? (
              <div className="text-slate-500 py-4 text-center">
                Tekan Play untuk melihat jejak eksekusi event DES.
              </div>
            ) : (
              recentEvents.map((ev) => (
                <div
                  key={`${ev.seq}-${ev.time}`}
                  className="flex items-center justify-between gap-2 rounded bg-slate-950/80 border border-slate-800/80 px-2.5 py-1.5"
                >
                  <span className="text-cyan-400 tabular-nums shrink-0">
                    t={ev.time.toFixed(2)}s
                  </span>
                  <span className="text-slate-200 truncate">{ev.detail}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
