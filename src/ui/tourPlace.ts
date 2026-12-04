// Where the tour's box goes next to the button it is explaining (pure, tested).

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The side of the box that faces the target (where the arrow sits), or null when there is no arrow. */
export type ArrowSide = 'left' | 'right' | 'top' | 'bottom' | null;
export interface Placement {
  x: number;
  y: number;
  side: ArrowSide;
  /** Arrow position along that side, in px from the box's top (left/right) or left (top/bottom). */
  at: number;
}

const GAP = 16;
const EDGE = 10;
const ARROW_INSET = 20;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * Right of the target, else left, below, above: the first side with room. With no room anywhere (phones) the box
 * docks to the top or bottom edge, whichever is further from the target. No target: centred.
 */
export function placeCard(target: Box | null, card: { w: number; h: number }, view: { w: number; h: number }): Placement {
  const midX = (view.w - card.w) / 2;
  if (!target) return { x: clamp(midX, EDGE, view.w - card.w - EDGE), y: clamp((view.h - card.h) / 2, EDGE, view.h - card.h - EDGE), side: null, at: 0 };
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  const alongY = clamp(cy - card.h / 2, EDGE, view.h - card.h - EDGE);
  const alongX = clamp(cx - card.w / 2, EDGE, view.w - card.w - EDGE);
  const atY = clamp(cy - alongY, ARROW_INSET, card.h - ARROW_INSET);
  const atX = clamp(cx - alongX, ARROW_INSET, card.w - ARROW_INSET);
  const fitsTall = card.h + 2 * EDGE <= view.h;
  const fitsWide = card.w + 2 * EDGE <= view.w;
  const right = target.x + target.w + GAP;
  if (fitsTall && right + card.w + EDGE <= view.w) return { x: right, y: alongY, side: 'left', at: atY };
  const left = target.x - GAP - card.w;
  if (fitsTall && left >= EDGE) return { x: left, y: alongY, side: 'right', at: atY };
  const below = target.y + target.h + GAP;
  if (fitsWide && below + card.h + EDGE <= view.h) return { x: alongX, y: below, side: 'top', at: atX };
  const above = target.y - GAP - card.h;
  if (fitsWide && above >= EDGE) return { x: alongX, y: above, side: 'bottom', at: atX };
  const dockTop = cy > view.h / 2;
  return { x: clamp(midX, EDGE, view.w - card.w - EDGE), y: dockTop ? EDGE : Math.max(EDGE, view.h - card.h - EDGE), side: null, at: 0 };
}

/** The smallest box around all of them, or null for none. */
export function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
