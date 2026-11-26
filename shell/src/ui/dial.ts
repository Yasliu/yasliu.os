import cairo from 'cairo';
import { clamp, glowStroke, rgb, setColor, text, type Ctx } from './draw.js';
import { font, palette } from '../tokens.js';

/**
 * The dial: the portfolio's rolling wheel, rebuilt for the desktop. A wheel with its centre off the left
 * edge of the screen; the workspaces sit on its rim among tick marks, the open one level with a notch.
 * Rolling it (mouse wheel, Super+scroll, keys) rolls the workspaces, one notch per notch.
 *
 * Everything about where things are lives in layoutDial(), a pure function: drawing and click
 * hit-testing both use it, so what you can see is exactly what you can click.
 */
export const STEP = (11 * Math.PI) / 180; // angle between one workspace and the next
const GAP = (3.5 * Math.PI) / 180; // extra room around the open one, so its neighbours stand clear of it
export const DIAL_WIDTH = 380;

export interface DialItem {
  /** "code.ts" */
  label: string;
  /** A Nerd Font glyph. */
  icon: string;
  /** Small line under the name: where it lives and how full it is. */
  sub: string;
  key: string;
  /** Has windows. */
  busy: boolean;
}

export interface DialView {
  items: DialItem[];
  /** Fractional index of the workspace at the notch (animated). */
  pos: number;
  /** Index the pointer is over, or -1. */
  hover: number;
  /** 0 to 1: the whole dial fading in and out. */
  alpha: number;
}

export interface Placed {
  i: number;
  x: number;
  y: number;
  /** Distance from the notch, in items. */
  d: number;
  alpha: number;
  scale: number;
  angle: number;
}

export interface Geometry {
  cx: number;
  cy: number;
  R: number;
  /** x of the rim at the notch. */
  rim: number;
  placed: Placed[];
}

export function layoutDial(w: number, h: number, count: number, pos: number): Geometry {
  const R = h * 0.6;
  const rim = w - 44;
  const cx = rim - R;
  const cy = h / 2;
  const placed: Placed[] = [];
  for (let i = 0; i < count; i++) {
    const off = i - pos;
    const d = Math.abs(off);
    const angle = off * STEP + Math.sign(off) * Math.min(d, 1) * GAP;
    placed.push({
      i, d, angle,
      x: cx + R * Math.cos(angle),
      y: cy + R * Math.sin(angle),
      alpha: d > 3.6 ? 0 : clamp(1 - Math.max(0, d - 0.6) * 0.22),
      scale: 1.22 - Math.min(d, 1) * 0.22,
    });
  }
  return { cx, cy, R, rim, placed };
}

/** Which item is under the point? Badge and label both count. */
export function itemAt(g: Geometry, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (const p of g.placed) {
    if (p.alpha < 0.2) continue;
    const inBadge = Math.hypot(x - p.x, y - p.y) < 24;
    const inLabel = x < p.x && x > p.x - 250 * p.scale && Math.abs(y - p.y) < 22 * p.scale;
    if (!inBadge && !inLabel) continue;
    const dist = Math.abs(y - p.y);
    if (dist < bestD) { best = p.i; bestD = dist; }
  }
  return best;
}

export function drawDial(cr: Ctx, w: number, h: number, view: DialView): void {
  const g = layoutDial(w, h, view.items.length, view.pos);
  const A = view.alpha;
  if (A <= 0) return;

  drawScrim(cr, g, A);

  // Tick marks outside the rim: ten between one workspace and the next. They move as the wheel turns.
  const reach = 1.0 / STEP; // items away from the notch that still fit on screen
  for (let k = Math.floor((view.pos - reach) * 10); k <= Math.ceil((view.pos + reach) * 10); k++) {
    const angle = (k / 10 - view.pos) * STEP;
    if (Math.abs(angle) > 1.0) continue;
    const major = ((k % 10) + 10) % 10 === 0;
    const len = major ? 13 : 6;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    cr.moveTo(g.cx + (g.R + 4) * ca, g.cy + (g.R + 4) * sa);
    cr.lineTo(g.cx + (g.R + 4 + len) * ca, g.cy + (g.R + 4 + len) * sa);
    setColor(cr, major ? palette['red-2'] : palette.ink, (major ? 0.85 : 0.4) * clamp(1 - Math.abs(angle)) * A);
    cr.setLineWidth(major ? 1.6 : 1);
    cr.stroke();
  }

  // The rim, with a glow.
  cr.arc(g.cx, g.cy, g.R, -1.0, 1.0);
  glowStroke(cr, palette.red, 1.4, 0.7 * A, 3);

  // Items, far ones first so the open one is on top.
  for (const p of [...g.placed].sort((a, b) => b.d - a.d)) drawItem(cr, view, p, A);

  // The notch, level with the open workspace.
  cr.moveTo(g.rim + 4, g.cy);
  cr.lineTo(g.rim + 30, g.cy);
  glowStroke(cr, palette.red, 2, A, 2);
}

/** A dark disc round the wheel that fades to nothing at the dial's right edge, so labels read over any window. */
function drawScrim(cr: Ctx, g: Geometry, A: number): void {
  const outer = g.R + 44;
  const grad = new cairo.RadialGradient(g.cx, g.cy, 0, g.cx, g.cy, outer);
  const [r, gg, b] = rgb(palette.void);
  grad.addColorStopRGBA(0, r, gg, b, 0.9 * A);
  grad.addColorStopRGBA((g.R - 30) / outer, r, gg, b, 0.9 * A);
  grad.addColorStopRGBA((g.R + 14) / outer, r, gg, b, 0.6 * A);
  grad.addColorStopRGBA(1, r, gg, b, 0);
  cr.arc(g.cx, g.cy, outer, 0, Math.PI * 2);
  cr.setSource(grad);
  cr.fill();
}

function drawItem(cr: Ctx, view: DialView, p: Placed, A: number): void {
  const item = view.items[p.i];
  if (!item || p.alpha <= 0.02) return;
  const on = p.d < 0.5;
  const alpha = p.alpha * A;
  const radius = 19 * (on ? 1.1 : 0.9);

  // The label sits to the left of its badge.
  const labelX = p.x - radius - 16;
  const px = 17 * p.scale;
  const color = on ? palette.ink : palette['ink-2'];
  if (on) {
    // a red halo: the same text a few times, wider and fainter
    for (let i = 3; i >= 1; i--) text(cr, item.label, labelX, p.y - 3, { px, weight: 800, color: palette.red, alpha: 0.07 * alpha * i / 3, align: 'right', middle: true, family: font.body });
  }
  const wLabel = text(cr, item.label, labelX, p.y - (on ? 7 : 5), { px, weight: on ? 800 : 600, color, alpha, align: 'right', middle: true });
  text(cr, item.sub, labelX, p.y + (on ? 14 : 12) * p.scale, { px: 12, color: palette.dim, alpha: alpha * (on ? 1 : 0.85), align: 'right', middle: true });

  // The number key, in a small box before the label.
  const kx = labelX - wLabel - 12;
  cr.rectangle(kx - 16, p.y - (on ? 7 : 5) - 9, 18, 18);
  setColor(cr, on ? palette.red : palette['line-strong'], alpha);
  cr.setLineWidth(1);
  cr.stroke();
  text(cr, item.key, kx - 7, p.y - (on ? 7 : 5), { px: 12, color: on ? palette.red : palette.dim, alpha, align: 'center', middle: true, weight: 700 });

  // The badge on the rim.
  cr.arc(p.x, p.y, radius, 0, Math.PI * 2);
  if (on) {
    setColor(cr, palette.red, alpha);
    cr.fillPreserve();
    setColor(cr, palette.red, alpha * 0.9);
    cr.setLineWidth(1);
    cr.stroke();
    cr.arc(p.x, p.y, radius + 5, 0, Math.PI * 2);
    setColor(cr, palette.red, alpha * 0.25);
    cr.setLineWidth(3);
    cr.stroke();
  } else {
    setColor(cr, palette.void, alpha);
    cr.fillPreserve();
    setColor(cr, view.hover === p.i ? palette.red : palette['line-strong'], alpha);
    cr.setLineWidth(1);
    cr.stroke();
  }
  text(cr, item.icon, p.x, p.y, { px: 15 * (on ? 1.1 : 0.95), family: font.icons, color: on ? palette.void : palette['ink-2'], alpha, align: 'center', middle: true, weight: 400 });
  if (item.busy && !on) {
    cr.arc(p.x + radius * 0.72, p.y - radius * 0.72, 3.2, 0, Math.PI * 2);
    setColor(cr, palette.green, alpha);
    cr.fill();
  }
}
