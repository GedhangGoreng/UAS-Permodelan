import React, { useEffect, useRef, useState } from 'react';
import type { LivePlaybackState } from '../sim/desEngine';
import type { MotorRecord } from '../sim/types';

interface SimulationCanvasProps {
  playback: LivePlaybackState;
  bufferLurus: number;
  durationSeconds: number;
  isPlaying: boolean;
  speed: number;
  onSelectMotor?: (motor: MotorRecord | null) => void;
}

interface RenderMotorItem {
  motor: MotorRecord;
  targetX: number;
  targetY: number;
  targetAngle: number;
  mode: 'maneuver' | 'queue' | 'serving' | 'exiting';
  maneuverProgress?: number;
  serviceProgress?: number;
}

interface VisualPos {
  x: number;
  y: number;
  angle: number;
}

const CANVAS_W = 1200;
const CANVAS_H = 540;

// Koordinat layout AnyLogic 2D Top-Down
const LANE_1_Y = 185;
const LANE_2_Y = 365;
const LANE_H = 66;
const BOOTH_X = 965;
const BARRIER_X = 1025;
const EXIT_X = 1155;
const QUEUE_FRONT_X = 910; // Slot 1 (paling dekat loket)
const QUEUE_REAR_BASE_X = 330; // Slot terakhir (buffer_lurus)

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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

/**
 * Menggambar sprite motor top-down (tanpa aset gambar eksternal).
 */
function drawMotorSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  item: RenderMotorItem,
  isSelected: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Warna status sesuai aturan visualisasi
  let bodyColor = '#06b6d4'; // cyan/biru normal
  let accentColor = '#a5f3fc';
  let helmetColor = '#f8fafc';
  if (item.mode === 'maneuver') {
    bodyColor = '#f59e0b'; // oranye/kuning manuver +5s
    accentColor = '#fde68a';
    helmetColor = '#fef3c7';
  } else if (item.motor.isLShape) {
    bodyColor = '#fb7185'; // coral/merah lembut histori spillover
    accentColor = '#fecdd3';
    helmetColor = '#fff1f2';
  } else if (item.mode === 'serving' || item.mode === 'exiting') {
    bodyColor = '#10b981'; // hijau saat dilayani/keluar
    accentColor = '#a7f3d0';
  }

  // Highlight seleksi atau manuver
  if (isSelected) {
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  if (item.mode === 'maneuver') {
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.fill();
    // Arc progress penalti +5s
    const prog = item.maneuverProgress ?? 0;
    ctx.beginPath();
    ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Bayangan motor
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  drawRoundedRect(ctx, -14, -6, 28, 14, 5);
  ctx.fill();

  // Ban belakang & ban depan
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -14, -3.2, 8, 6.4, 2);
  ctx.fill();
  drawRoundedRect(ctx, 7, -2.8, 7, 5.6, 2);
  ctx.fill();

  // Bodi motor
  ctx.fillStyle = bodyColor;
  drawRoundedRect(ctx, -11, -5.5, 21, 11, 4.5);
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Lampu depan (kecil di ujung kanan)
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(10.5, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Setang motor
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4.5, -8.5);
  ctx.lineTo(5.5, 8.5);
  ctx.stroke();

  // Pengendara (bahu & helm top-down)
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, -6, -6.5, 8, 13, 4);
  ctx.fill();
  ctx.fillStyle = helmetColor;
  ctx.beginPath();
  ctx.arc(-1, 0, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();

  // Badge +5s tegak (tidak ikut berotasi) saat sedang manuver L-Shape
  if (item.mode === 'maneuver') {
    ctx.save();
    ctx.fillStyle = '#f59e0b';
    drawRoundedRect(ctx, x - 15, y - 28, 30, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+5s', x, y - 21);
    ctx.restore();
  }
}

function buildRenderItems(
  pb: LivePlaybackState,
  slotCount: number,
  slotStep: number
): RenderMotorItem[] {
  const items: RenderMotorItem[] = [];
  const t = pb.currentTime;

  const processGate = (
    gateState: LivePlaybackState['gate1'],
    laneY: number,
    isUpper: boolean
  ) => {
    // 1. Motor di antrean lurus (slot 1 paling dekat loket, index 0)
    gateState.queueMotors.forEach((m, idx) => {
      const clampedIdx = Math.min(idx, slotCount + 1);
      const slotX = QUEUE_FRONT_X - (clampedIdx + 0.5) * slotStep;
      items.push({
        motor: m,
        targetX: slotX,
        targetY: laneY,
        targetAngle: 0,
        mode: 'queue',
      });
    });

    // 2. Motor di Zona Manuver L-Shape (belokan 90 derajat di belakang slot ke-bufferLurus)
    const cornerX = QUEUE_REAR_BASE_X - 36;
    gateState.maneuveringMotors.forEach((m, idx) => {
      const start = m.maneuverStartTime ?? m.waktuDatang;
      const end = m.maneuverEndTime ?? start + 5;
      const prog = Math.max(
        0,
        Math.min(1, (t - start) / Math.max(0.01, end - start))
      );
      // Jalur huruf L: bergerak 90 derajat mendekati garis belokan menuju antrean lurus
      const offsetDir = isUpper ? -1 : 1;
      const startY = laneY + offsetDir * (92 + (idx % 3) * 18);
      const curY = startY + (laneY - startY) * (prog * 0.82);
      const curX = cornerX + prog * 18 - Math.floor(idx / 3) * 26;
      items.push({
        motor: m,
        targetX: curX,
        targetY: curY,
        targetAngle: isUpper ? Math.PI / 2 : -Math.PI / 2,
        mode: 'maneuver',
        maneuverProgress: prog,
      });
    });

    // 3. Motor sedang dilayani di pos loket
    if (gateState.servingMotor) {
      items.push({
        motor: gateState.servingMotor,
        targetX: BOOTH_X + 10,
        targetY: laneY,
        targetAngle: 0,
        mode: 'serving',
        serviceProgress: gateState.serviceProgress,
      });
    }

    // 4. Motor keluar melewati palang barrier ke Sink
    gateState.exitingMotors.forEach((m) => {
      const exitStart = m.waktuSelesaiLayanan ?? t;
      const prog = Math.max(0, Math.min(1, (t - exitStart) / 2.2));
      items.push({
        motor: m,
        targetX: BARRIER_X + 18 + prog * (EXIT_X - BARRIER_X + 20),
        targetY: laneY,
        targetAngle: 0,
        mode: 'exiting',
      });
    });
  };

  processGate(pb.gate1, LANE_1_Y, true);
  processGate(pb.gate2, LANE_2_Y, false);

  return items;
}

export const SimulationCanvas: React.FC<SimulationCanvasProps> = ({
  playback,
  bufferLurus,
  durationSeconds,
  isPlaying,
  onSelectMotor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualPositionsRef = useRef<Map<number, VisualPos>>(new Map());
  const lastFrameTsRef = useRef<number>(0);
  const barrierAngleRef = useRef<[number, number]>([0, 0]);
  const lastPlaybackTimeRef = useRef<number>(playback.currentTime);
  const [selectedMotorId, setSelectedMotorId] = useState<number | null>(null);
  const [hoveredMotor, setHoveredMotor] = useState<{
    motor: MotorRecord;
    clientX: number;
    clientY: number;
  } | null>(null);

  // Hitung panjang slot dinamis berdasarkan bufferLurus
  const slotCount = Math.max(1, bufferLurus);
  const laneLength = QUEUE_FRONT_X - QUEUE_REAR_BASE_X;
  const slotStep = laneLength / slotCount;

  // Render frame via requestAnimationFrame / saat playback berubah
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nowTs = performance.now();
    const dt = lastFrameTsRef.current
      ? Math.min(0.05, (nowTs - lastFrameTsRef.current) / 1000)
      : 0.016;
    lastFrameTsRef.current = nowTs;

    // Jika waktu loncat jauh (misal reset atau scrub timeline), snap posisi
    const jumped = Math.abs(playback.currentTime - lastPlaybackTimeRef.current) > 4;
    lastPlaybackTimeRef.current = playback.currentTime;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(CANVAS_W * dpr);
    const targetH = Math.round(CANVAS_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Background aspal / area parkir top-down
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Grid halus gaya AnyLogic
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= CANVAS_W; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, CANVAS_H);
      ctx.stroke();
    }
    for (let gy = 0; gy <= CANVAS_H; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(CANVAS_W, gy);
      ctx.stroke();
    }

    // 2. Konteks visual kiri: Gate Tap Kartu (di luar lingkup simulasi)
    ctx.save();
    drawRoundedRect(ctx, 18, 66, 175, 444, 10);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Jalur non-aktif Tap Kartu
    ctx.fillStyle = '#162033';
    drawRoundedRect(ctx, 56, 110, 96, 350, 8);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Garis lajur putus-putus vertikal
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.beginPath();
    ctx.moveTo(104, 125);
    ctx.lineTo(104, 445);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mesin Reader Tap Kartu & Palang Non-Aktif
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, 42, 130, 18, 28, 4);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(62, 141, 86, 5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GATE TAP KARTU', 105, 88);
    ctx.fillStyle = '#64748b';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText('(Jalur Terpisah / Non-Aktif)', 105, 102);

    ctx.save();
    ctx.translate(105, 295);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    drawRoundedRect(ctx, -74, -26, 148, 52, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    ctx.fillText('Tap Kartu', 0, -6);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 9.5px Inter, system-ui, sans-serif';
    ctx.fillText('Di luar lingkup simulasi', 0, 10);
    ctx.restore();
    ctx.restore();

    // 3. Zona L-Shape Spillover & Jalur Antrean Lurus Gate 1 dan Gate 2
    const drawLaneArchitecture = (
      laneY: number,
      gateNum: 1 | 2,
      isUpper: boolean,
      gateState: LivePlaybackState['gate1'],
      barrierIdx: 0 | 1
    ) => {
      const topY = laneY - LANE_H / 2;
      const cornerX = QUEUE_REAR_BASE_X - 72;
      const bendDir = isUpper ? -1 : 1;
      const lEndY = isUpper ? laneY - 122 : laneY + 122;

      // Jalur Belokan L-Shape 90 derajat di belakang slot ke-bufferLurus
      ctx.save();
      ctx.fillStyle = '#172033';
      ctx.beginPath();
      if (isUpper) {
        ctx.moveTo(QUEUE_REAR_BASE_X, topY);
        ctx.lineTo(cornerX, topY);
        ctx.lineTo(cornerX, lEndY);
        ctx.lineTo(cornerX + LANE_H, lEndY);
        ctx.lineTo(cornerX + LANE_H, topY + LANE_H);
        ctx.lineTo(QUEUE_REAR_BASE_X, topY + LANE_H);
      } else {
        ctx.moveTo(QUEUE_REAR_BASE_X, topY);
        ctx.lineTo(cornerX + LANE_H, topY);
        ctx.lineTo(cornerX + LANE_H, lEndY);
        ctx.lineTo(cornerX, lEndY);
        ctx.lineTo(cornerX, topY + LANE_H);
        ctx.lineTo(QUEUE_REAR_BASE_X, topY + LANE_H);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Garis arsir zona spillover L-Shape
      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.fill();

      // Panah arah belokan 90 derajat (L-Shape)
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const arrowStartY = isUpper ? lEndY + 14 : lEndY - 14;
      const arrowMidX = cornerX + LANE_H / 2;
      ctx.moveTo(arrowMidX, arrowStartY);
      ctx.lineTo(arrowMidX, laneY);
      ctx.lineTo(QUEUE_REAR_BASE_X - 8, laneY);
      ctx.stroke();
      // Mata panah
      ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.beginPath();
      ctx.moveTo(QUEUE_REAR_BASE_X - 4, laneY);
      ctx.lineTo(QUEUE_REAR_BASE_X - 13, laneY - 5);
      ctx.lineTo(QUEUE_REAR_BASE_X - 13, laneY + 5);
      ctx.closePath();
      ctx.fill();

      // Label Zona Spillover / Manuver +5s
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const labelY = isUpper ? lEndY - 14 : lEndY + 16;
      ctx.fillText('Zona Spillover / Manuver +5s', arrowMidX + 24, labelY);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 9.5px Inter, system-ui, sans-serif';
      ctx.fillText(
        `Belokan 90° (L-Shape) G${gateNum}`,
        arrowMidX + 24,
        labelY + bendDir * -12
      );
      ctx.restore();

      // Jalur Antrean Lurus sampai Exit
      ctx.fillStyle = '#1e293b';
      drawRoundedRect(ctx, QUEUE_REAR_BASE_X, topY, EXIT_X - QUEUE_REAR_BASE_X + 25, LANE_H, 4);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Garis slot antrean 1 .. bufferLurus
      for (let i = 0; i < slotCount; i++) {
        const sx = QUEUE_FRONT_X - (i + 1) * slotStep;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, topY + 6);
        ctx.lineTo(sx, topY + LANE_H - 6);
        ctx.stroke();

        // Nomor slot 1 di paling depan (kanan), bufferLurus di paling belakang (kiri)
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), sx + slotStep / 2, topY + LANE_H - 7);
      }

      // Garis batas putus-putus merah/oranye di ujung slot ke-bufferLurus
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle =
        gateState.queueMotors.length >= bufferLurus ? '#ef4444' : '#f97316';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(QUEUE_REAR_BASE_X, topY - 4);
      ctx.lineTo(QUEUE_REAR_BASE_X, topY + LANE_H + 4);
      ctx.stroke();
      ctx.restore();

      // Label Gate di sebelah kiri atas jalur
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`GATE ${gateNum} — Antrean Lurus`, QUEUE_REAR_BASE_X + 8, topY - 10);

      // Pos Loket Petugas Karcis
      const boothBoxY = isUpper ? topY - 30 : topY + LANE_H + 4;
      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, BOOTH_X - 24, boothBoxY, 72, 26, 6);
      ctx.fill();
      ctx.strokeStyle = gateState.servingMotor ? '#f59e0b' : '#10b981';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Status IDLE / BUSY badge di pos loket
      const isBusy = Boolean(gateState.servingMotor);
      ctx.fillStyle = isBusy ? '#f59e0b' : '#10b981';
      ctx.beginPath();
      ctx.arc(BOOTH_X - 11, boothBoxY + 13, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isBusy ? '#fde68a' : '#a7f3d0';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(isBusy ? 'BUSY' : 'IDLE', BOOTH_X - 3, boothBoxY + 16.5);

      // Zona kotak pelayanan loket di jalur
      ctx.strokeStyle = isBusy
        ? 'rgba(245, 158, 11, 0.7)'
        : 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, QUEUE_FRONT_X + 12, topY + 6, 86, LANE_H - 12, 6);
      ctx.stroke();

      // Progress bar sisa waktu layanan di loket
      if (isBusy) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
        drawRoundedRect(
          ctx,
          QUEUE_FRONT_X + 14,
          topY + 8,
          82 * gateState.serviceProgress,
          LANE_H - 16,
          4
        );
        ctx.fill();
      }

      // Palang Barrier Buka-Tutup
      // Membuka (hijau) saat ada motor keluar; tertutup/melayani (merah) saat idle/busy
      const isOpening = gateState.exitingMotors.length > 0;
      const targetBarrierAngle = isOpening ? -Math.PI * 0.42 : 0;
      const curAngle = barrierAngleRef.current[barrierIdx];
      const nextAngle = jumped
        ? targetBarrierAngle
        : curAngle + (targetBarrierAngle - curAngle) * Math.min(1, dt * 12);
      barrierAngleRef.current[barrierIdx] = nextAngle;

      ctx.save();
      ctx.translate(BARRIER_X, topY + 4);
      ctx.rotate(nextAngle);
      ctx.fillStyle = isOpening ? '#22c55e' : '#ef4444';
      drawRoundedRect(ctx, -3, 0, 6, LANE_H - 8, 3);
      ctx.fill();
      // Garis putih strip barrier
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let sy = 10; sy < LANE_H - 16; sy += 14) {
        ctx.fillRect(-2.5, sy, 5, 5);
      }
      ctx.restore();

      // Tiang engsel barrier
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(BARRIER_X, topY + 4, 5, 0, Math.PI * 2);
      ctx.fill();

      // Label Sink / Keluar
      ctx.fillStyle = '#64748b';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', EXIT_X - 18, laneY + 4);
    };

    drawLaneArchitecture(LANE_1_Y, 1, true, playback.gate1, 0);
    drawLaneArchitecture(LANE_2_Y, 2, false, playback.gate2, 1);

    // 4. Anotasi Skala Jarak Jalur Lurus di tengah antara Gate 1 dan Gate 2
    const rulerY = (LANE_1_Y + LANE_2_Y) / 2;
    const approxMeters =
      bufferLurus === 13
        ? '27,16'
        : bufferLurus === 9
          ? '18,80'
          : (bufferLurus * 2.09).toFixed(2).replace('.', ',');
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(QUEUE_REAR_BASE_X, rulerY);
    ctx.lineTo(QUEUE_FRONT_X, rulerY);
    // Tick kiri & kanan
    ctx.moveTo(QUEUE_REAR_BASE_X, rulerY - 6);
    ctx.lineTo(QUEUE_REAR_BASE_X, rulerY + 6);
    ctx.moveTo(QUEUE_FRONT_X, rulerY - 6);
    ctx.lineTo(QUEUE_FRONT_X, rulerY + 6);
    ctx.stroke();

    const scaleText = `~${approxMeters} m (${bufferLurus} motor × ~2 m)`;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    const textW = ctx.measureText(scaleText).width + 20;
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, (QUEUE_REAR_BASE_X + QUEUE_FRONT_X) / 2 - textW / 2, rulerY - 12, textW, 24, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scaleText, (QUEUE_REAR_BASE_X + QUEUE_FRONT_X) / 2, rulerY);
    ctx.restore();

    // 5. Update posisi interpolasi dan gambar semua motor
    const renderItems = buildRenderItems(playback, slotCount, slotStep);
    const activeIds = new Set<number>();
    const lerpAlpha = jumped || !isPlaying ? 1 : 1 - Math.exp(-dt * 14);

    for (const item of renderItems) {
      activeIds.add(item.motor.id);
      const prev = visualPositionsRef.current.get(item.motor.id);
      let vx = item.targetX;
      let vy = item.targetY;
      let vAngle = item.targetAngle;

      if (prev && !jumped) {
        vx = prev.x + (item.targetX - prev.x) * lerpAlpha;
        vy = prev.y + (item.targetY - prev.y) * lerpAlpha;
        vAngle = prev.angle + (item.targetAngle - prev.angle) * lerpAlpha;
      }

      visualPositionsRef.current.set(item.motor.id, {
        x: vx,
        y: vy,
        angle: vAngle,
      });

      drawMotorSprite(
        ctx,
        vx,
        vy,
        vAngle,
        item,
        selectedMotorId === item.motor.id
      );
    }

    // Bersihkan posisi motor yang sudah keluar dari layar
    for (const id of visualPositionsRef.current.keys()) {
      if (!activeIds.has(id)) {
        visualPositionsRef.current.delete(id);
      }
    }

    // 6. HUD Overlay ringkas di bagian atas canvas
    ctx.save();
    drawRoundedRect(ctx, 18, 12, CANVAS_W - 36, 40, 8);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const maneuverTotal =
      playback.gate1.maneuveringMotors.length +
      playback.gate2.maneuveringMotors.length;
    const g1Count = playback.gate1.queueMotors.length;
    const g2Count = playback.gate2.queueMotors.length;

    const hudItems = [
      {
        label: 'WAKTU SIMULASI',
        val: `${formatClock(playback.currentTime)} / ${formatClock(durationSeconds)} (${playback.currentTime.toFixed(0)}s)`,
        color: '#38bdf8',
      },
      {
        label: 'ANTREAN G1',
        val: `${g1Count} / ${bufferLurus}`,
        color: g1Count >= bufferLurus ? '#fb7185' : '#34d399',
      },
      {
        label: 'ANTREAN G2',
        val: `${g2Count} / ${bufferLurus}`,
        color: g2Count >= bufferLurus ? '#fb7185' : '#34d399',
      },
      {
        label: 'MANUVER (+5s)',
        val: `${maneuverTotal} motor`,
        color: maneuverTotal > 0 ? '#fbbf24' : '#94a3b8',
      },
      {
        label: 'DATANG / SPILLOVER',
        val: `${playback.kpis.totalMotorDatang} / ${playback.kpis.totalSpillover} (${playback.kpis.spilloverRatePct.toFixed(1)}%)`,
        color: '#f8fafc',
      },
    ];

    const colW = (CANVAS_W - 60) / hudItems.length;
    hudItems.forEach((h, i) => {
      const cx = 34 + i * colW;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(h.label, cx, 26);

      ctx.fillStyle = h.color;
      ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(h.val, cx, 42);
    });
    ctx.restore();

    ctx.restore();
  }, [playback, bufferLurus, durationSeconds, isPlaying, selectedMotorId, slotCount, slotStep]);

  // Interaksi klik/hover pada sprite motor di Canvas
  const findMotorNearPointer = (
    e: React.MouseEvent<HTMLCanvasElement>
  ): MotorRecord | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    let closest: MotorRecord | null = null;
    let minDist = 22;

    const allMotors = [
      ...playback.gate1.queueMotors,
      ...playback.gate1.maneuveringMotors,
      ...(playback.gate1.servingMotor ? [playback.gate1.servingMotor] : []),
      ...playback.gate1.exitingMotors,
      ...playback.gate2.queueMotors,
      ...playback.gate2.maneuveringMotors,
      ...(playback.gate2.servingMotor ? [playback.gate2.servingMotor] : []),
      ...playback.gate2.exitingMotors,
    ];

    for (const m of allMotors) {
      const pos = visualPositionsRef.current.get(m.id);
      if (!pos) continue;
      const d = Math.hypot(pos.x - mx, pos.y - my);
      if (d < minDist) {
        minDist = d;
        closest = m;
      }
    }
    return closest;
  };

  return (
    <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
      <canvas
        ref={canvasRef}
        className="w-full h-auto block cursor-pointer"
        style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        onMouseMove={(e) => {
          const hit = findMotorNearPointer(e);
          if (hit) {
            setHoveredMotor({
              motor: hit,
              clientX: e.clientX,
              clientY: e.clientY,
            });
          } else {
            setHoveredMotor(null);
          }
        }}
        onMouseLeave={() => setHoveredMotor(null)}
        onClick={(e) => {
          const hit = findMotorNearPointer(e);
          setSelectedMotorId(hit ? hit.id : null);
          onSelectMotor?.(hit);
        }}
      />

      {/* Legenda Status Visual di bagian bawah Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-900/90 border-t border-slate-800 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-cyan-500 inline-block" />
            Motor Normal (Antrean Lurus)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
            Manuver L-Shape (<span className="font-mono text-amber-300">+5s</span>)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-400 inline-block" />
            Histori Terkena Spillover L-Shape
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
            Sedang Dilayani / Keluar (Barrier Hijau)
          </span>
        </div>
        <span className="text-slate-400 text-[11px]">
          Klik motor pada canvas untuk inspeksi detail entitas
        </span>
      </div>

      {/* Hover Tooltip */}
      {hoveredMotor && (
        <div
          className="fixed z-50 pointer-events-none rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-2xl text-slate-100 backdrop-blur"
          style={{
            left: Math.min(window.innerWidth - 220, hoveredMotor.clientX + 14),
            top: Math.max(12, hoveredMotor.clientY - 12),
          }}
        >
          <div className="font-bold text-cyan-300">
            Motor #{hoveredMotor.motor.id} • Gate {hoveredMotor.motor.gateIndex + 1}
          </div>
          <div className="mt-1 space-y-0.5 tabular-nums text-slate-300">
            <div>Datang: {hoveredMotor.motor.waktuDatang.toFixed(2)}s</div>
            <div>
              Status L-Shape:{' '}
              <span
                className={
                  hoveredMotor.motor.isLShape
                    ? 'text-amber-300 font-semibold'
                    : 'text-emerald-300'
                }
              >
                {hoveredMotor.motor.isLShape ? 'Ya (+5.0s manuver)' : 'Tidak (Lurus)'}
              </span>
            </div>
            {hoveredMotor.motor.wq !== null && (
              <div>Wq: {hoveredMotor.motor.wq.toFixed(2)}s</div>
            )}
            {hoveredMotor.motor.serviceTime !== null && (
              <div>Service: {hoveredMotor.motor.serviceTime.toFixed(2)}s</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
