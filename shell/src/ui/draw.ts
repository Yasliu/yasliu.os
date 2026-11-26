import cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import { font } from '../tokens.js';

export type Ctx = cairo.Context;

export const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const setColor = (cr: Ctx, hex: string, alpha = 1): void => { const [r, g, b] = rgb(hex); cr.setSourceRGBA(r, g, b, alpha); };
export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export interface TextOpts {
  px: number;
  color: string;
  alpha?: number;
  weight?: number;
  family?: string;
  align?: 'left' | 'center' | 'right';
  /** Treat y as the vertical middle of the line instead of its top. */
  middle?: boolean;
}

const cache = new Map<string, Pango.FontDescription>();
function fontDesc(family: string, px: number, weight: number): Pango.FontDescription {
  const key = `${family}|${px}|${weight}`;
  let fd = cache.get(key);
  if (!fd) {
    fd = new Pango.FontDescription();
    fd.set_family(family);
    fd.set_weight(weight as Pango.Weight);
    fd.set_absolute_size(px * Pango.SCALE);
    cache.set(key, fd);
  }
  return fd;
}

/** Draws a line of text and returns its width in pixels. */
export function text(cr: Ctx, s: string, x: number, y: number, o: TextOpts): number {
  const layout = PangoCairo.create_layout(cr);
  layout.set_font_description(fontDesc(o.family ?? font.body, o.px, o.weight ?? 500));
  layout.set_text(s, -1);
  const [w, h] = layout.get_pixel_size();
  const ox = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  const oy = o.middle ? y - h / 2 : y;
  cr.moveTo(ox, oy);
  setColor(cr, o.color, o.alpha ?? 1);
  PangoCairo.show_layout(cr, layout);
  cr.newPath(); // moveTo left a point in the path; the next stroke() would draw a line to it
  return w;
}

/** A soft glow made of a few widening, fainter strokes of the current path (blur is not available in cairo). */
export function glowStroke(cr: Ctx, color: string, width: number, alpha = 1, spread = 3): void {
  for (let i = spread; i >= 1; i--) {
    setColor(cr, color, (alpha * 0.1) / i * 1.4);
    cr.setLineWidth(width + i * 3);
    cr.strokePreserve();
  }
  setColor(cr, color, alpha);
  cr.setLineWidth(width);
  cr.stroke();
}
