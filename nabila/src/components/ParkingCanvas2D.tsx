import React, { useEffect, useRef } from 'react';
import { BUFFER_LURUS, TrigunaParkingSimulation } from '../simulation/engine';
import {
  BARRIER_X,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  GATE_LANE_Y,
  LOKET_X,
  SELECT_OUTPUT_POS,
  SINK_POS,
  SLOT_1_X,
  SLOT_COUNT,
  SLOT_SPACING,
  SOURCE_POS,
  getStraightSlotPos,
} from '../simulation/layout';
import { GateIndex, MotorAgent } from '../simulation/types';

interface ParkingCanvas2DProps {
  simRef: React.MutableRefObject<TrigunaParkingSimulation>;
  tickVersion: number;
  selectedMotorId: number | null;
  onSelectMotor: (id: number | null) => void;
}

export const ParkingCanvas2D: React.FC<ParkingCanvas2DProps> = ({
  simRef,
  tickVersion,
  selectedMotorId,
  onSelectMotor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const render = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      const width = Math.max(360, rect.width);
      const height = (width * CANVAS_HEIGHT) / CANVAS_WIDTH;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale((width * dpr) / CANVAS_WIDTH, (height * dpr) / CANVAS_HEIGHT);
      drawParkingWorld(ctx, simRef.current, selectedMotorId);
      ctx.restore();
    };

    render();
    const ro = new ResizeObserver(render);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [simRef, tickVersion, selectedMotorId]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const wy = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;

    let nearestId: number | null = null;
    let bestDist = 26;
    for (const m of simRef.current.motors.values()) {
      if (m.visualState === 'DEPARTED') continue;
      const d = Math.hypot(m.x - wx, m.y - wy);
      if (d < bestDist) {
        bestDist = d;
        nearestId = m.id;
      }
    }
    onSelectMotor(nearestId);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-2xl"
    >
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="block cursor-crosshair select-none"
        title="Klik ikon motor untuk melihat atribut agent (waktuMasuk, isNgaret, kenaAntreanL, Wq)"
      />
    </div>
  );
};

function drawParkingWorld(
  ctx: CanvasRenderingContext2D,
  sim: TrigunaParkingSimulation,
  selectedMotorId: number | null
) {
  // 1. Background (AnyLogic 2D top-down slate asphalt)
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle engineering grid
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.20)';
  ctx.lineWidth = 0.8;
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

  // 2. Routing guides from source -> selectOutput5 -> 3 lanes -> sink1
  drawFlowLines(ctx);

  // 3. Draw 3 Parallel Gate Lanes, Slots 1..9, L-Shape Zones, Booths & Barriers
  ([0, 1, 2] as GateIndex[]).forEach((gIdx) => {
    drawGateLane(ctx, sim, gIdx);
  });

  // 4. Source, selectOutput5, and sink1 blocks (AnyLogic Process Modeling visual cues)
  drawSourceNode(ctx, sim.totalMotorDatang);
  drawSelectOutputNode(ctx);
  drawSinkNode(ctx, sim.totalMotorKeluar);

  // 5. Draw all active Motorcycles (top-down icons)
  for (const m of sim.motors.values()) {
    if (m.visualState === 'DEPARTED') continue;
    drawMotorTopDown(ctx, m, m.id === selectedMotorId, sim.simTime);
  }

  // 6. Top HUD (mm:ss / 50:00, Masuk, Keluar, Beban per gate)
  drawHud(ctx, sim);
}

function drawFlowLines(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2.2;

  // Source -> selectOutput5
  ctx.beginPath();
  ctx.moveTo(SOURCE_POS.x + 28, SOURCE_POS.y);
  ctx.lineTo(SELECT_OUTPUT_POS.x - 16, SELECT_OUTPUT_POS.y);
  ctx.stroke();

  // selectOutput5 -> 3 lanes entry (behind slot 9)
  const laneEntryX = 250;
  ([0, 1, 2] as GateIndex[]).forEach((gIdx) => {
    const ly = GATE_LANE_Y[gIdx];
    ctx.beginPath();
    ctx.moveTo(SELECT_OUTPUT_POS.x + 16, SELECT_OUTPUT_POS.y);
    ctx.bezierCurveTo(185, SELECT_OUTPUT_POS.y, 195, ly, laneEntryX, ly);
    ctx.stroke();

    // Exit merge: Gate barrier -> sink1
    ctx.beginPath();
    ctx.moveTo(BARRIER_X + 35, ly);
    ctx.bezierCurveTo(895, ly, 915, SINK_POS.y, SINK_POS.x - 30, SINK_POS.y);
    ctx.stroke();
  });
  ctx.restore();
}

function drawGateLane(ctx: CanvasRenderingContext2D, sim: TrigunaParkingSimulation, gateIdx: GateIndex) {
  const gate = sim.gates[gateIdx];
  const y = GATE_LANE_Y[gateIdx];
  const laneLeft = SLOT_1_X - 8 * SLOT_SPACING - 28; // ~264
  const laneRight = BARRIER_X + 42; // ~837
  const laneH = 62;

  // Asphalt lane surface
  ctx.save();
  roundRect(ctx, laneLeft, y - laneH / 2, laneRight - laneLeft, laneH, 10);
  ctx.fillStyle = '#141e33';
  ctx.fill();
  ctx.strokeStyle = gate.queue.length >= BUFFER_LURUS ? 'rgba(249, 115, 22, 0.75)' : 'rgba(71, 85, 105, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 90° L-Shape Spillover Zone behind Slot 9
  const lX = laneLeft - 76;
  const lW = 72;
  const lY = gateIdx === 0 ? y - 102 : y + 12;
  const lH = 90;
  roundRect(ctx, lX, lY, lW, lH, 8);
  ctx.fillStyle = gate.queue.length >= BUFFER_LURUS ? 'rgba(239, 68, 68, 0.18)' : 'rgba(249, 115, 22, 0.08)';
  ctx.fill();
  ctx.strokeStyle = gate.queue.length >= BUFFER_LURUS ? '#ef4444' : 'rgba(249, 115, 22, 0.45)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.setLineDash([]);

  // 90-degree bend arrow indicator
  ctx.fillStyle = gate.queue.length >= BUFFER_LURUS ? '#fca5a5' : '#fdba74';
  ctx.font = '700 8.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('L-SHAPE 90°', lX + lW / 2, gateIdx === 0 ? lY + 13 : lY + lH - 16);
  ctx.font = '600 8px ui-monospace, monospace';
  ctx.fillText('Spillover +5s', lX + lW / 2, gateIdx === 0 ? lY + 24 : lY + lH - 5);

  // Straight Slots 1..9 (buffer_lurus = 9)
  for (let s = 0; s < SLOT_COUNT; s++) {
    const pos = getStraightSlotPos(gateIdx, s);
    const occupied = s < gate.queue.length;
    ctx.save();
    roundRect(ctx, pos.x - 18, pos.y - 17, 36, 34, 5);
    ctx.fillStyle = occupied ? 'rgba(14, 165, 233, 0.14)' : 'rgba(15, 23, 42, 0.65)';
    ctx.fill();
    ctx.strokeStyle = occupied ? 'rgba(56, 189, 248, 0.55)' : 'rgba(71, 85, 105, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = occupied ? '#7dd3fc' : '#64748b';
    ctx.font = '700 8.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${s + 1}`, pos.x, pos.y + 26);
    ctx.restore();
  }

  // Gate Header Label on top-left of lane
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${gate.name} (${gate.anylogicName})`, laneLeft + 8, y - laneH / 2 - 7);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 9.5px ui-monospace, monospace';
  ctx.fillText(
    `Q: ${gate.queue.length} | Masuk: ${gate.enteredCount} | Selesai: ${gate.servedCount}`,
    laneLeft + 145,
    y - laneH / 2 - 7
  );

  // Pos Loket Karcis Booth (above lane next to LOKET_X)
  const isBusy = gate.busyMotorId !== null;
  roundRect(ctx, LOKET_X - 24, y - 44, 48, 22, 5);
  ctx.fillStyle = isBusy ? 'rgba(244, 63, 94, 0.22)' : 'rgba(16, 185, 129, 0.18)';
  ctx.fill();
  ctx.strokeStyle = isBusy ? '#fb7185' : '#34d399';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isBusy ? '#fda4af' : '#6ee7b7';
  ctx.font = '800 9.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isBusy ? 'BUSY' : 'IDLE', LOKET_X, y - 30);

  // Service progress bar under booth when busy
  if (isBusy && gate.busySince !== null && gate.serviceEndsAt !== null) {
    const dur = Math.max(0.01, gate.serviceEndsAt - gate.busySince);
    const pct = Math.max(0, Math.min(1, (sim.simTime - gate.busySince) / dur));
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(LOKET_X - 20, y - 20, 40, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(LOKET_X - 20, y - 20, 40 * pct, 4);
  }

  // Palang Buka-Tutup (Barrier Arm)
  const openRatio = gate.barrierOpenRatio;
  const pivotX = BARRIER_X;
  const pivotY = y - 24;
  // Post
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(pivotX - 4, pivotY - 4, 8, 8);

  // Arm rotates from closed (90 deg down across lane, angle = PI/2) to open (angle = 0 horizontal along side)
  const armAngle = (Math.PI / 2) * (1 - openRatio);
  const armLen = 46;
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(armAngle);
  // Red-white barrier arm
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = openRatio > 0.35 ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(armLen, 0);
  ctx.stroke();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(armLen, 0);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawSourceNode(ctx: CanvasRenderingContext2D, totalMasuk: number) {
  ctx.save();
  roundRect(ctx, SOURCE_POS.x - 32, SOURCE_POS.y - 34, 64, 68, 10);
  ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '800 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('source', SOURCE_POS.x, SOURCE_POS.y - 14);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 8.5px Inter, system-ui, sans-serif';
  ctx.fillText('Parkir Masuk', SOURCE_POS.x, SOURCE_POS.y);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px ui-monospace, monospace';
  ctx.fillText(`${totalMasuk}`, SOURCE_POS.x, SOURCE_POS.y + 18);
  ctx.restore();
}

function drawSelectOutputNode(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(SELECT_OUTPUT_POS.x, SELECT_OUTPUT_POS.y);
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 22);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.fillStyle = '#1e293b';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('select', 0, -2);
  ctx.fillText('Output5', 0, 8);
  ctx.restore();
}

function drawSinkNode(ctx: CanvasRenderingContext2D, totalKeluar: number) {
  ctx.save();
  roundRect(ctx, SINK_POS.x - 34, SINK_POS.y - 34, 68, 68, 10);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('sink1', SINK_POS.x, SINK_POS.y - 14);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 8.5px Inter, system-ui, sans-serif';
  ctx.fillText('Keluar Gate', SINK_POS.x, SINK_POS.y);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px ui-monospace, monospace';
  ctx.fillText(`${totalKeluar}`, SINK_POS.x, SINK_POS.y + 18);
  ctx.restore();
}

function drawMotorTopDown(
  ctx: CanvasRenderingContext2D,
  m: MotorAgent,
  selected: boolean,
  simTime: number
) {
  // Color specification:
  // Normal: Biru/Hijau (#10b981 / #0ea5e9)
  // isNgaret: Ungu/Kuning (#a855f7, badge Ngaret +4s)
  // kenaAntreanL: Merah/Oranye (#ef4444 / #f97316, badge L +5s)
  let bodyColor = '#0ea5e9';
  let accentColor = '#7dd3fc';
  let badgeText = '';
  let badgeBg = '';

  if (m.kenaAntreanL && m.isNgaret) {
    bodyColor = '#ef4444';
    accentColor = '#fde047';
    badgeText = 'L+5s · Ng+4s';
    badgeBg = '#dc2626';
  } else if (m.kenaAntreanL) {
    bodyColor = '#f97316';
    accentColor = '#fed7aa';
    badgeText = 'L +5s';
    badgeBg = '#ea580c';
  } else if (m.isNgaret) {
    bodyColor = '#a855f7';
    accentColor = '#fde047';
    badgeText = 'Ngaret +4s';
    badgeBg = '#7e22ce';
  }

  ctx.save();
  ctx.translate(m.x, m.y);

  if (selected) {
    const r = 20 + Math.sin(simTime * 10) * 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Rotate top-down motorcycle toward movement direction
  ctx.save();
  ctx.rotate(m.angle);

  // Rear & Front Tires
  ctx.fillStyle = '#020617';
  roundRect(ctx, -14, -3.2, 8, 6.4, 2);
  ctx.fill();
  roundRect(ctx, 7, -3, 7, 6, 2);
  ctx.fill();

  // Chassis / Body
  roundRect(ctx, -10, -5.5, 19, 11, 4.5);
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Handlebars
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5.5, -8);
  ctx.lineTo(5.5, 8);
  ctx.stroke();

  // Rider Helmet (top-down circle)
  ctx.beginPath();
  ctx.arc(-1, 0, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = m.isNgaret ? '#facc15' : '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Headlight glow
  ctx.beginPath();
  ctx.arc(11.5, 0, 2, 0, Math.PI * 2);
  ctx.fillStyle = '#fef08a';
  ctx.fill();

  ctx.restore();

  // Status Badge above motor
  if (badgeText) {
    ctx.font = '700 7.5px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(badgeText).width + 6;
    roundRect(ctx, -tw / 2, -20, tw, 11, 3);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, 0, -12);
  }

  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, sim: TrigunaParkingSimulation) {
  const sec = Math.floor(sim.simTime);
  const mm = Math.floor(sec / 60);
  const ss = sec % 60;
  const clock = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} / 50:00`;

  ctx.save();
  roundRect(ctx, 16, 12, 665, 32, 8);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.font = '700 11.5px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`t = ${clock} (${sim.simTime.toFixed(1)}s)`, 28, 32);

  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    `Masuk: ${sim.totalMotorDatang}  |  Keluar: ${sim.totalMotorKeluar}  |  Spillover L: ${sim.totalSpillover}`,
    245,
    32
  );

  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(
    `Beban: G1=${sim.gates[0].enteredCount} · G2=${sim.gates[1].enteredCount} · G3=${sim.gates[2].enteredCount}`,
    498,
    32
  );

  // Mode badge top-right
  const modeLabel =
    sim.penaltyMode === 'IN_DELAY'
      ? 'Mode +5s: Delay Loket (Nabila)'
      : 'Mode +5s: Pre-Queue Travel';
  roundRect(ctx, CANVAS_WIDTH - 235, 12, 220, 32, 8);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
  ctx.stroke();
  ctx.fillStyle = '#fdba74';
  ctx.font = '700 10.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${modeLabel} · Seed ${sim.seed}`, CANVAS_WIDTH - 125, 32);

  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
