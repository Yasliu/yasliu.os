import cairo from 'cairo';
import { font, palette } from '../tokens.js';
import { clamp, setColor, type Ctx } from '../ui/draw.js';

/**
 * An eye drawn in characters, ported from the portfolio. The iris looks where it is told (the mouse, when the
 * dashboard has it), it blinks now and then, and on a touch screen or when nothing is pointing it looks about
 * by itself. The gaze numbers shown beside it are the real ones.
 */
const SCLERA = ' .:-';
const IRIS = ' .:-=+*#%@';
const LASHES = [-0.78, -0.6, -0.42, -0.24, -0.06, 0.12, 0.3, 0.48, 0.66, 0.82];
const CW = 7;
const CH = 12;

export class Eye {
  gx = 0;
  gy = 0;
  blinks = 0;
  private blinkAt = -1;
  private nextBlink = 2.2;
  private wander = { x: 0, y: 0, until: 0 };

  /** `look` is where to look in this widget's pixels, or null to look about by itself. */
  draw(cr: Ctx, w: number, h: number, t: number, dt: number, look: { x: number; y: number } | null, wake = 1): void {
    const a = Math.min(w * 0.44, h * 0.62);
    const cx0 = w / 2;
    const cy0 = h * 0.5;

    let wantX: number;
    let wantY: number;
    if (look) {
      wantX = clamp((look.x - cx0) / (a * 1.5), -1, 1);
      wantY = clamp((look.y - cy0) / a, -1, 1);
    } else {
      if (t > this.wander.until) {
        const ahead = Math.random() < 0.4; // now and then, straight at whoever is there
        this.wander = ahead
          ? { x: (Math.random() - 0.5) * 0.14, y: Math.random() * 0.14 - 0.04, until: t + 1.8 + Math.random() * 1.4 }
          : { x: Math.random() * 2 - 1, y: (Math.random() * 2 - 1) * 0.75, until: t + 0.7 + Math.random() * 1.1 };
      }
      wantX = this.wander.x;
      wantY = this.wander.y;
    }
    const follow = Math.min(1, dt * 14);
    this.gx += (wantX - this.gx) * follow;
    this.gy += (wantY - this.gy) * follow;

    let open = 1;
    if (this.blinkAt < 0 && t > this.nextBlink) { this.blinkAt = t; this.blinks++; }
    if (this.blinkAt >= 0) {
      const p = (t - this.blinkAt) / 0.26;
      open = 1 - Math.sin(Math.PI * clamp(p)) * 0.96;
      if (p >= 1) { this.blinkAt = -1; this.nextBlink = t + 2.4 + Math.random() * 3.2; }
    }
    open *= wake;

    const cx = cx0 + this.gx * a * 0.03;
    const cy = cy0 + this.gy * a * 0.02;
    const ix = this.gx * 0.4;
    const iy = this.gy * 0.2;
    const pupil = 0.125 + 0.035 * (1 - clamp(Math.hypot(this.gx, this.gy)));
    const px = cx + ix * a;
    const py = cy + iy * a;

    // a red glow behind it
    const glow = new cairo.RadialGradient(cx, cy, 0, cx, cy, a * 1.25);
    glow.addColorStopRGBA(0, 1, 0.17, 0.17, 0.16 * wake);
    glow.addColorStopRGBA(1, 1, 0.17, 0.17, 0);
    cr.setSource(glow);
    cr.paint();

    // the cross-hair through the iris
    setColor(cr, palette['red-2'], 0.2 * wake);
    cr.setLineWidth(1);
    cr.setDash([2, 6], 0);
    cr.moveTo(0, py); cr.lineTo(w, py);
    cr.moveTo(px, 0); cr.lineTo(px, h);
    cr.stroke();
    cr.setDash([], 0);

    cr.selectFontFace(font.body, cairo.FontSlant.NORMAL, cairo.FontWeight.BOLD);
    cr.setFontSize(CH * 0.92);
    const put = (ch: string, x: number, y: number, hex: string, alpha: number): void => {
      setColor(cr, hex, alpha);
      cr.moveTo(x - CW / 2, y + CH * 0.3);
      cr.showText(ch);
    };
    const lid = (u: number): [number, number, number] => {
      const k = Math.max(0, 1 - u * u);
      return [-0.52 * Math.pow(k, 0.8) * open, 0.38 * Math.pow(k, 0.9) * open, k];
    };

    const c0 = Math.floor((cx - 1.08 * a) / CW), c1 = Math.ceil((cx + 1.08 * a) / CW);
    const r0 = Math.floor((cy - 0.9 * a) / CH), r1 = Math.ceil((cy + 0.55 * a) / CH);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = (c + 0.5) * CW, y = (r + 0.5) * CH;
        const u = (x - cx) / a, v = (y - cy) / a;
        if (Math.abs(u) > 1.05) continue;
        const [up, lo, k] = lid(u);
        const brow = -0.7 + 0.14 * u * u + (1 - open) * 0.06;
        if (Math.abs(u) < 0.88 && Math.abs(v - brow) < 0.02) { put('=', x, y, palette.ink, 0.4); continue; }
        if (k <= 0.004) continue;
        if (Math.abs(v - up) < 0.03) { put('#', x, y, '#FFFFFF', 0.97); continue; }
        if (Math.abs(v - lo) < 0.026) { put('=', x, y, palette.ink, 0.75); continue; }
        if (open > 0.25 && Math.abs(v - (up - 0.09)) < 0.02) { put('-', x, y, palette.ink, 0.42); continue; }
        if (!(v > up && v < lo)) continue;
        const edge = clamp(Math.min(v - up, lo - v) / 0.11, 0.25, 1);
        const dx = u - ix, dy = v - iy, ri = Math.hypot(dx, dy);
        if (Math.hypot(u - (ix - 0.085), v - (iy - 0.09)) < 0.038 && open > 0.4) { put('@', x, y, '#FFFFFF', 1); continue; }
        if (ri < 0.33) {
          if (ri < pupil) continue;
          const rr = ri / 0.33;
          const streak = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 22 + rr * 5 + t * 0.15);
          const level = clamp(0.35 + 0.4 * streak + 0.25 * rr);
          const ring = rr > 0.9 || ri < pupil + 0.022;
          put(IRIS[Math.round(level * (IRIS.length - 1))], x, y, ring ? palette.red : palette['red-2'], ring ? 0.95 * edge : (0.4 + 0.6 * level) * edge);
          continue;
        }
        const s = (0.12 + 0.3 * k) * clamp(edge + 0.2);
        const idx = Math.min(SCLERA.length - 1, Math.floor(s * 8));
        if (!idx) continue;
        put(SCLERA[idx], x, y, u < -0.82 ? palette['red-2'] : palette.ink, s + 0.15);
      }
    }
    if (open > 0.5) {
      for (const u of LASHES) {
        const [up] = lid(u);
        const glyph = u < -0.2 ? '\\' : u > 0.2 ? '/' : '|';
        for (let n = 1; n <= 3; n++) put(glyph, (Math.floor((cx + (u + u * 0.55 * 0.05 * n) * a) / CW) + 0.5) * CW, (Math.floor((cy + (up - 0.05 * n) * a) / CH) + 0.5) * CH, palette.ink, 0.8);
      }
    }

    // corner brackets: it is being tracked, too
    setColor(cr, palette.red, 0.7 * wake);
    cr.setLineWidth(1);
    const bx = Math.min(1.1 * a, w / 2 - 6), by0 = Math.max(cy - 0.85 * a, 6), by1 = Math.min(cy + 0.6 * a, h - 6);
    for (const [sx, sy, yy] of [[-1, 1, by0], [1, 1, by0], [-1, -1, by1], [1, -1, by1]] as const) {
      cr.moveTo(cx + sx * bx, yy + sy * 14); cr.lineTo(cx + sx * bx, yy); cr.lineTo(cx + sx * (bx - 14), yy);
      cr.stroke();
    }
    cr.newPath();
  }
}
