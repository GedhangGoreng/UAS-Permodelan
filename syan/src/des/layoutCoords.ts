import { GateId, Point2D, SpilloverBranch } from './types';

/**
 * Top-down 2D Canvas coordinate system (1160 x 620 logical units).
 * Left: Tap Kartu (inactive reference lane) + Spawn / Entry Plaza
 * Middle: 2 Cabang Spillover L-Shape (A & B) behind Slot 9 + 9 Straight Slots (1..9)
 * Right: Gate 1 & Gate 2 Ticket Booths + Barriers + Exit (Sink)
 */
export const CANVAS_WIDTH = 1160;
export const CANVAS_HEIGHT = 620;

export const GATE_1_Y = 185;
export const GATE_2_Y = 445;

export const ENTRY_SPAWN_POINT: Point2D = { x: 245, y: 315 };

export const GATE_POS_Y: Record<GateId, number> = {
  1: GATE_1_Y,
  2: GATE_2_Y,
};

// Straight queue slots 1..9 (slot 1 is closest to gate booth, slot 9 is at the back)
export const SLOT_1_X = 870;
export const SLOT_SPACING_X = 48; // Slot 9 sits at x = 870 - 8 * 48 = 486
export const SLOT_9_X = SLOT_1_X - 8 * SLOT_SPACING_X; // 486

export const BOOTH_X = 955;
export const BARRIER_X = 995;
export const EXIT_SINK_X = 1125;

// Spillover L-Shape Branches behind Slot 9 (x < 486)
export const SPILLOVER_DIVIDER_X = 452;

export function getGateStraightSlotPoint(gateId: GateId, slotZeroBased: number): Point2D {
  const y = GATE_POS_Y[gateId];
  const clampedSlot = Math.min(8, Math.max(0, slotZeroBased));
  return {
    x: SLOT_1_X - clampedSlot * SLOT_SPACING_X,
    y,
  };
}

export function getGateSpilloverPoint(
  gateId: GateId,
  branch: SpilloverBranch,
  indexInBranch: number
): Point2D {
  const baseY = GATE_POS_Y[gateId];
  // Branch A angles upward (-68px), Branch B angles downward (+68px) forming L-Shape branches
  const offsetY = branch === 'A' ? -68 : 68;
  const clampedIdx = Math.min(5, Math.max(0, indexInBranch));
  return {
    x: 410 - clampedIdx * 36,
    y: baseY + offsetY,
  };
}

export function getGateOverflowQueuePoint(
  gateId: GateId,
  branch: SpilloverBranch,
  overflowIdx: number
): Point2D {
  const baseY = GATE_POS_Y[gateId];
  const offsetY = branch === 'A' ? -44 : 44;
  const clampedIdx = Math.min(6, Math.max(0, overflowIdx));
  return {
    x: 428 - clampedIdx * 32,
    y: baseY + offsetY,
  };
}

export function getGateServicePoint(gateId: GateId): Point2D {
  return { x: BOOTH_X, y: GATE_POS_Y[gateId] };
}

export function getGateExitPoint(gateId: GateId): Point2D {
  return { x: EXIT_SINK_X, y: GATE_POS_Y[gateId] };
}
