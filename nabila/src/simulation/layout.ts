import { GateIndex } from './types';

export const CANVAS_WIDTH = 1060;
export const CANVAS_HEIGHT = 540;

// Y-center of the 3 parallel gate lanes
export const GATE_LANE_Y: Record<GateIndex, number> = {
  0: 135, // Gate 1 (delay)
  1: 270, // Gate 2 (delay1)
  2: 405, // Gate 3 (delay2)
};

// Key X coordinates (left-to-right flow: Source -> L-Spillover -> Slots 9..1 -> Loket -> Sink1)
export const SOURCE_POS = { x: 48, y: 270 };
export const SELECT_OUTPUT_POS = { x: 138, y: 270 };

// Slot 1 (index 0, closest to loket) at x = 676, Slot 9 (index 8) at x = 292 (spacing 48 px)
export const SLOT_COUNT = 9;
export const SLOT_1_X = 676;
export const SLOT_SPACING = 48;
export const LOKET_X = 748;
export const BARRIER_X = 795;
export const SINK_POS = { x: 985, y: 270 };

/** Returns world position for straight queue slot index (0 = slot 1 near loket, 8 = slot 9) */
export function getStraightSlotPos(gateIdx: GateIndex, slotIdx: number): { x: number; y: number } {
  const y = GATE_LANE_Y[gateIdx];
  const x = SLOT_1_X - slotIdx * SLOT_SPACING;
  return { x, y };
}

/**
 * Returns world position in the 90° L-Shape spillover zone behind Slot 9 (slotIdx >= 9).
 * Turns 90 degrees downward/upward from behind slot 9 so the L-shape geometry is visually unmistakable!
 */
export function getLShapeSpilloverPos(gateIdx: GateIndex, slotIdx: number): {
  x: number;
  y: number;
  angle: number;
} {
  const baseX = SLOT_1_X - 8 * SLOT_SPACING - 42; // ~250px (right behind slot 9)
  const laneY = GATE_LANE_Y[gateIdx];
  const overflowOrder = slotIdx - 9; // 0, 1, 2, ...
  // Gate 1 bends upward toward top, Gate 2 bends slightly down/compact, Gate 3 bends downward
  if (gateIdx === 0) {
    return {
      x: baseX - Math.floor(overflowOrder / 3) * 32,
      y: laneY - 28 - (overflowOrder % 3) * 26,
      angle: Math.PI / 2, // facing down toward lane
    };
  }
  if (gateIdx === 1) {
    return {
      x: baseX - Math.floor(overflowOrder / 2) * 34,
      y: laneY + 34 + (overflowOrder % 2) * 26,
      angle: -Math.PI / 2, // facing up toward lane
    };
  }
  return {
    x: baseX - Math.floor(overflowOrder / 3) * 32,
    y: laneY + 30 + (overflowOrder % 3) * 26,
    angle: -Math.PI / 2, // facing up toward lane
  };
}

export const NABILA_BENCHMARK = {
  totalMasuk: 278,
  totalKeluar: 273,
  g1Masuk: 128,
  g2Masuk: 104,
  g3Masuk: 46,
};
