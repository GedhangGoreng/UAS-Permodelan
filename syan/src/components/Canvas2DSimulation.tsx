import React, { useEffect, useRef, useState } from 'react';
import {
  BARRIER_X,
  BOOTH_X,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ENTRY_SPAWN_POINT,
  EXIT_SINK_X,
  GATE_POS_Y,
  SLOT_9_X,
  SPILLOVER_DIVIDER_X,
  getGateSpilloverPoint,
  getGateStraightSlotPoint,
} from '../des/layoutCoords';
import { BUFFER_LURUS, SIM_DURATION_SECONDS } from '../des/engine';
import { GateId, MotorEntity, Point2D, SimSnapshot } from '../des/types';

interface Canvas2DSimulationProps {
  snapshot: SimSnapshot;
  isRunning: boolean;
}

interface HoverTip {
  x: number;
  y: number;
  title: string;
  lines: string[];
  border: string;
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60)
    .toString()
    .padStart(2, '0');
  const ss = (s % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

function interpolateMotorPos(m: MotorEntity, clock: number): Point2D {
  const dur = m.moveEndTime - m.moveStartTime;
  if (dur <= 1e-6 || clock >= m.moveEndTime) return m.toPoint;
  if (clock <= m.moveStartTime) return m.fromPoint;
  const t = (clock - m.moveStartTime) / dur;
  const smooth = t * t * (3 - 2 * t);
  return {
    x: m.fromPoint.x + (m.toPoint.x - m.fromPoint.x) * smooth,
    y: m.fromPoint.y + (m.toPoint.y - m.fromPoint.y) * smooth,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const Canvas2DSimulation: React.FC<Canvas2DSimulationProps> = ({
  snapshot,
  isRunning,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animPhaseRef = useRef(0);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const drawLoop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (isRunning) {
        animPhaseRef.current = (animPhaseRef.current + dt * 36) % 1000;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const tw = Math.floor(CANVAS_WIDTH * dpr);
          const th = Math.floor(CANVAS_HEIGHT * dpr);
          if (canvas.width !== tw || canvas.height !== th) {
            canvas.width = tw;
            canvas.height = th;
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          renderTopDownScene(ctx, snapshot, animPhaseRef.current, ts);
          ctx.restore();
        }
      }

      if (isRunning) {
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    rafId = requestAnimationFrame(drawLoop);
    return () => cancelAnimationFrame(rafId);
  }, [snapshot, isRunning]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const ly = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;

    for (let i = snapshot.motors.length - 1; i >= 0; i--) {
      const m = snapshot.motors[i];
      const pos = interpolateMotorPos(m, snapshot.clock);
      if (Math.hypot(lx - pos.x, ly - pos.y) <= 16) {
        const stateText =
          m.state === 'maneuvering'
            ? `Manuver Spillover Cabang ${m.spilloverBranch} (+5.0s)`
            : m.state === 'in_service'
              ? `Dilayani di Gate ${m.gateId}`
              : m.state === 'queuing'
                ? `Mengantre di Gate ${m.gateId}`
                : 'Keluar Sistem (Sink)';
        setHoverTip({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          title: `Motor #${m.id} • Gate ${m.gateId}`,
          lines: [
            `Status: ${stateText}`,
            `Tipe Jalur: ${m.isLShape ? `L-Shape Spillover (${m.spilloverBranch})` : 'Jalur Lurus Normal'}`,
            `Waktu Datang: ${m.waktuDatang.toFixed(2)} dtk`,
            m.wq !== null ? `Wq Aktual: ${m.wq.toFixed(2)} dtk` : 'Wq: Menunggu layanan...',
          ],
          border: m.isLShape ? 'border-amber-400/70' : 'border-cyan-400/70',
        });
        return;
      }
    }

    for (const gid of [1, 2] as GateId[]) {
      const gy = GATE_POS_Y[gid];
      if (Math.abs(lx - BOOTH_X) <= 36 && Math.abs(ly - gy) <= 36) {
        const gm = snapshot.gates[gid];
        setHoverTip({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          title: `Loket Karcis Gate ${gid}`,
          lines: [
            `Status: ${gm.busy ? `BUSY (Motor #${gm.servingMotorId})` : 'IDLE'}`,
            `Antrean Lurus: ${Math.min(BUFFER_LURUS, gm.queueLength)} / ${BUFFER_LURUS} (Total Queue: ${gm.queueLength})`,
            `Manuver Spillover: Cabang A=${gm.maneuverCountA}, Cabang B=${gm.maneuverCountB}`,
            `Utilisasi ρ: ${gm.utilizationPct.toFixed(2)}%`,
          ],
          border: gm.busy ? 'border-rose-400/70' : 'border-emerald-400/70',
        });
        return;
      }
    }

    setHoverTip(null);
  };

  const g1 = snapshot.gates[1];
  const g2 = snapshot.gates[2];

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl">
      {/* HUD Overlay Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-cyan-300 ring-1 ring-slate-800">
            <span
              className={`h-2 w-2 rounded-full ${
                snapshot.isFinished
                  ? 'bg-emerald-400'
                  : isRunning
                    ? 'animate-pulse bg-cyan-400'
                    : 'bg-amber-400'
              }`}
            />
            <span className="font-bold">
              {formatMMSS(snapshot.clock)} / 50:00
            </span>
            <span className="text-slate-400">
              ({snapshot.clock.toFixed(0)} / {SIM_DURATION_SECONDS}s)
            </span>
          </div>

          <span className="rounded-lg bg-slate-800/80 px-2.5 py-1 font-mono text-[11px] text-slate-200">
            Seed: <strong className="text-cyan-300">{snapshot.seed}</strong>
          </span>

          <span className="rounded-lg bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] text-sky-300 ring-1 ring-sky-500/25">
            Gate 1: <strong>{g1.queueLength}</strong> / 9{' '}
            <span className="text-amber-300">
              (A:{g1.maneuverCountA} B:{g1.maneuverCountB})
            </span>
          </span>

          <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300 ring-1 ring-emerald-500/25">
            Gate 2: <strong>{g2.queueLength}</strong> / 9{' '}
            <span className="text-amber-300">
              (A:{g2.maneuverCountA} B:{g2.maneuverCountB})
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="rounded-lg bg-slate-800/90 px-2.5 py-1 text-slate-200">
            Total Datang: <strong className="text-white">{snapshot.totalMotorDatang}</strong>
          </span>
          <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300 ring-1 ring-amber-500/30">
            Total Spillover: <strong>{snapshot.totalSpillover}</strong> (
            {snapshot.spilloverRatePct.toFixed(1)}%)
          </span>
        </div>
      </div>

      {/* Main 2D HTML5 Canvas */}
      <div className="relative w-full bg-[#090f1c]">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverTip(null)}
          className="block w-full cursor-crosshair"
          style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
        />

        {hoverTip && (
          <div
            className={`pointer-events-none absolute z-20 min-w-[230px] rounded-xl border bg-slate-900/95 p-2.5 text-xs shadow-2xl backdrop-blur ${hoverTip.border}`}
            style={{
              left: Math.min(hoverTip.x + 14, 680),
              top: Math.max(10, hoverTip.y - 24),
            }}
          >
            <div className="mb-1 font-bold text-white">{hoverTip.title}</div>
            <div className="space-y-0.5 text-[11px] text-slate-300">
              {hoverTip.lines.map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/85 px-4 py-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded-sm bg-sky-400" />
            Motor Normal (Slot 1–9)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded-sm bg-amber-400" />
            Spillover Manuver (+5s di Cabang A/B)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded-sm bg-rose-400" />
            Histori Eks-Spillover L-Shape
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Barrier Terbuka / IDLE
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Barrier Tertutup / BUSY
          </span>
        </div>
        <span className="text-slate-500">
          Hover motor atau loket untuk detail waktu datang &amp; antrean
        </span>
      </div>
    </div>
  );
};

function renderTopDownScene(
  ctx: CanvasRenderingContext2D,
  snapshot: SimSnapshot,
  animPhase: number,
  nowMs: number
): void {
  // 1. Asphalt Floor + Architectural Grid
  ctx.fillStyle = '#090f1c';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CANVAS_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= CANVAS_HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }

  // Title banner inside blueprint
  ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    'LAYOUT TOP-DOWN BASELINE: TAP OUT PARKIR MOTOR KARCIS TRIGUNA (2 GATE • BUFFER LURUS = 9 • 2 CABANG SPILLOVER)',
    24,
    24
  );

  // 2. Left Context Zone: Inactive Tap Kartu Lane
  drawRoundedRect(ctx, 20, 44, 155, 536, 12);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.fill();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);

  // Inactive Tap Kartu lane road
  drawRoundedRect(ctx, 45, 110, 105, 420, 8);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
  ctx.stroke();

  // Inactive Tap Kartu reader box
  drawRoundedRect(ctx, 72, 135, 50, 28, 6);
  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 9px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAP KARTU', 97, 152);

  // Label "Tap Kartu - di luar lingkup simulasi"
  ctx.save();
  ctx.translate(97, 340);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Tap Kartu - di luar lingkup simulasi', 0, 4);
  ctx.restore();

  // 3. Entry Distribution Plaza (Routing Point)
  drawRoundedRect(ctx, 195, 230, 95, 170, 12);
  ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ARUS MASUK', ENTRY_SPAWN_POINT.x, 255);
  ctx.fillText('ROUTING GATE', ENTRY_SPAWN_POINT.x, 269);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 9px monospace';
  ctx.fillText('min(load1,load2)', ENTRY_SPAWN_POINT.x, 382);

  // 4. Draw Both Gates (Straight 9 Slots + L-Shape Spillover Branches + Booth + Barrier)
  drawGateCorridor(ctx, 1, snapshot.gates[1], snapshot.clock, animPhase);
  drawGateCorridor(ctx, 2, snapshot.gates[2], snapshot.clock, animPhase);

  // 5. Exit Sink Zone
  drawRoundedRect(ctx, EXIT_SINK_X - 48, 44, 64, 536, 10);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.save();
  ctx.translate(EXIT_SINK_X - 16, 312);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#34d399';
  ctx.font = '700 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`KELUAR / SINK (${snapshot.totalSelesaiKeluar})`, 0, 4);
  ctx.restore();

  // 6. Draw Motor Entities on Top
  for (const motor of snapshot.motors) {
    drawMotorEntity(ctx, motor, snapshot.clock, nowMs);
  }
}

function drawGateCorridor(
  ctx: CanvasRenderingContext2D,
  gateId: GateId,
  metrics: SimSnapshot['gates'][GateId],
  clock: number,
  animPhase: number
): void {
  const gy = GATE_POS_Y[gateId];
  const zoneTop = gy - 122;
  const zoneH = 244;

  // Outer Gate Container Zone
  drawRoundedRect(ctx, 305, zoneTop, 765, zoneH, 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle =
    metrics.queueLength >= BUFFER_LURUS
      ? 'rgba(245, 158, 11, 0.65)'
      : 'rgba(51, 65, 85, 0.85)';
  ctx.lineWidth = metrics.queueLength >= BUFFER_LURUS ? 2 : 1.5;
  ctx.stroke();

  // Gate Header Label & Live Status
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 12px Inter, system-ui, sans-serif';
  ctx.fillText(`GATE ${gateId} — LOKET KARCIS`, 322, zoneTop + 20);

  // Status Pill IDLE / BUSY
  const pillX = 940;
  const pillY = zoneTop + 8;
  drawRoundedRect(ctx, pillX, pillY, 64, 20, 6);
  ctx.fillStyle = metrics.busy
    ? 'rgba(244, 63, 94, 0.22)'
    : 'rgba(16, 185, 129, 0.2)';
  ctx.fill();
  ctx.strokeStyle = metrics.busy ? '#fb7185' : '#34d399';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = metrics.busy ? '#fda4af' : '#6ee7b7';
  ctx.font = '700 10px monospace';
  ctx.fillText(metrics.busy ? 'BUSY' : 'IDLE', pillX + 32, pillY + 13.5);

  // Connecting road from Entry Spawn to Spillover Hub
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ENTRY_SPAWN_POINT.x + 36, ENTRY_SPAWN_POINT.y);
  ctx.lineTo(318, gy);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -animPhase;
  ctx.stroke();
  ctx.restore();

  // 2 Spillover L-Shape Branch Lanes (Cabang A upper, Cabang B lower)
  const branchA = getGateSpilloverPoint(gateId, 'A', 0);
  const branchB = getGateSpilloverPoint(gateId, 'B', 0);

  for (const [branchLabel, pt, dir] of [
    ['Spillover A (+5s)', branchA, -1],
    ['Spillover B (+5s)', branchB, 1],
  ] as const) {
    // L-Shape angled lane polygon
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(318, gy + dir * 68);
    ctx.lineTo(428, gy + dir * 68);
    ctx.lineTo(SLOT_9_X - 24, gy);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(318, gy + dir * 68);
    ctx.lineTo(428, gy + dir * 68);
    ctx.lineTo(SLOT_9_X - 24, gy);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 9.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(branchLabel, 322, pt.y + (dir < 0 ? -20 : 28));
  }

  // Straight Lane Asphalt (Slots 1..9 -> Booth -> Exit)
  drawRoundedRect(ctx, SLOT_9_X - 30, gy - 24, 585, 48, 8);
  ctx.fillStyle = '#111c33';
  ctx.fill();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Dashed Red/Orange Threshold Line right behind Slot 9 (buffer_lurus = 9)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(SPILLOVER_DIVIDER_X, gy - 36);
  ctx.lineTo(SPILLOVER_DIVIDER_X, gy + 36);
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#fda4af';
  ctx.font = '700 8.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BATAS 9', SPILLOVER_DIVIDER_X, gy - 42);

  // Draw 9 Numbered Slots (1 closest to booth, 9 at the back)
  for (let s = 0; s < BUFFER_LURUS; s++) {
    const slotPt = getGateStraightSlotPoint(gateId, s);
    drawRoundedRect(ctx, slotPt.x - 19, slotPt.y - 16, 38, 32, 5);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
    ctx.fill();
    ctx.strokeStyle =
      s === 8 ? 'rgba(245, 158, 11, 0.6)' : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.font = '700 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${s + 1}`, slotPt.x, slotPt.y + 3);
  }

  // Ticket Booth (Pos Loket Petugas)
  drawRoundedRect(ctx, BOOTH_X - 24, gy - 54, 48, 24, 6);
  ctx.fillStyle = metrics.busy ? '#1e3a8a' : '#0f766e';
  ctx.fill();
  ctx.strokeStyle = metrics.busy ? '#60a5fa' : '#2dd4bf';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 9px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`LOKET ${gateId}`, BOOTH_X, gy - 39);

  // Service Progress Bar inside booth if BUSY
  if (
    metrics.busy &&
    metrics.serviceStartTime !== null &&
    metrics.serviceEndTime !== null &&
    metrics.serviceEndTime > metrics.serviceStartTime
  ) {
    const pct = Math.min(
      1,
      Math.max(
        0,
        (clock - metrics.serviceStartTime) /
          (metrics.serviceEndTime - metrics.serviceStartTime)
      )
    );
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(BOOTH_X - 20, gy - 26, 40, 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(BOOTH_X - 20, gy - 26, 40 * pct, 4);
  }

  // Barrier Gate (Palang Buka-Tutup: Merah tertutup saat BUSY, Hijau terbuka saat IDLE)
  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.fillRect(BARRIER_X - 4, gy - 28, 8, 8);
  ctx.beginPath();
  ctx.moveTo(BARRIER_X, gy - 24);
  if (metrics.busy) {
    // Closed barrier vertically across lane
    ctx.lineTo(BARRIER_X, gy + 22);
    ctx.strokeStyle = '#ef4444';
  } else {
    // Open barrier angled up/forward
    ctx.lineTo(BARRIER_X + 26, gy - 42);
    ctx.strokeStyle = '#22c55e';
  }
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Gate Utilization & Stats Footer inside Zone
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 10px monospace';
  ctx.fillText(
    `Utilisasi ρ: ${metrics.utilizationPct.toFixed(1)}%  |  Lmax: ${metrics.lMax}  |  L95: ${metrics.l95.toFixed(1)}  |  Spillover Gate ${gateId}: ${metrics.spilloverCount}`,
    490,
    zoneTop + zoneH - 12
  );
}

function drawMotorEntity(
  ctx: CanvasRenderingContext2D,
  motor: MotorEntity,
  clock: number,
  nowMs: number
): void {
  const pos = interpolateMotorPos(motor, clock);

  let alpha = 1;
  if (motor.state === 'exiting') {
    const dur = Math.max(0.1, motor.moveEndTime - motor.moveStartTime);
    const t = Math.min(1, Math.max(0, (clock - motor.moveStartTime) / dur));
    alpha = Math.max(0.15, 1 - t * 0.85);
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pos.x, pos.y);

  // Determine motorcycle color scheme per spec:
  // - Yellow/Orange (+5s badge) while maneuvering in Cabang A/B
  // - Soft Red/Coral tint if isLShape after returning to straight queue/service
  // - Blue/Green for normal straight-queue motors
  let bodyColor = motor.state === 'in_service' ? '#10b981' : '#38bdf8';
  let strokeColor = '#e0f2fe';
  if (motor.state === 'maneuvering') {
    bodyColor = '#f59e0b';
    strokeColor = '#fef3c7';
  } else if (motor.isLShape) {
    bodyColor = '#fb7185';
    strokeColor = '#ffe4e6';
  }

  // Pulsing glow when maneuvering +5s
  if (motor.state === 'maneuvering') {
    const pulse = 15 + Math.sin(nowMs / 150 + motor.id) * 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Draw top-down motorcycle silhouette rotated along heading
  ctx.save();
  ctx.rotate(motor.headingRad);

  // Wheels
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-13, -3.5, 6, 7);
  ctx.fillRect(8, -3.5, 6, 7);

  // Motorcycle chassis
  drawRoundedRect(ctx, -11, -5.5, 22, 11, 4);
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  // Handlebars
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, -8);
  ctx.lineTo(6, 8);
  ctx.stroke();

  // Headlight
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(11, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Rider helmet
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-1, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();

  // Badge "+5s" for maneuvering L-Shape motors
  if (motor.state === 'maneuvering') {
    drawRoundedRect(ctx, -14, -22, 28, 13, 4);
    ctx.fillStyle = '#b45309';
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+5s', 0, -12.5);
  }

  ctx.restore();
}
