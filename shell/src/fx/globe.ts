import { palette } from '../tokens.js';
import { daylight, subsolar } from '../logic/sun.js';
import { clamp, glowStroke, setColor, text, type Ctx } from '../ui/draw.js';
import { LAND_ROWS, LAND_STEP } from './land.js';

/**
 * The world as dots of land, turning, with Dhaka and Wuhan marked and an arc between them. Ported from the
 * portfolio, with one real addition: the night side is dimmed from the sun's actual position, so it is a world clock.
 */
const rad = Math.PI / 180;
type V = [number, number, number];
const DHAKA = { name: 'DHAKA', lat: 23.81, lon: 90.41 };
const WUHAN = { name: 'WUHAN', lat: 30.59, lon: 114.31 };
const unit = (p: { lat: number; lon: number }): V => [Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad), Math.cos(p.lat * rad) * Math.cos(p.lon * rad)];

const km = (() => { const [a, b] = [unit(DHAKA), unit(WUHAN)]; return Math.round(Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * 6371); })();

interface Dot { lon: number; lat: number; ux: number; uy: number; uz: number; hot: boolean }
const land: Dot[] = [];
LAND_ROWS.forEach((row, j) => {
  const lat = 90 - LAND_STEP / 2 - j * LAND_STEP;
  const clat = Math.cos(lat * rad);
  for (let i = 0; i < row.length * 4; i++) {
    if (!((parseInt(row[i >> 2], 16) >> (3 - (i & 3))) & 1)) continue;
    const hash = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    if ((hash % 1000) / 1000 > clat) continue; // thin the dots toward the poles, where the cells bunch up
    const lon = -180 + LAND_STEP / 2 + i * LAND_STEP + (((hash >> 10) % 100) / 100 - 0.5) * 1.2;
    land.push({ lon, lat, ux: clat * Math.sin(lon * rad), uy: Math.sin(lat * rad), uz: clat * Math.cos(lon * rad), hot: hash % 41 === 0 });
  }
});

export class Globe {
  lon0 = 105 * rad;
  tilt = 0.42;
  vel = 0;
  dragging = false;

  draw(cr: Ctx, w: number, h: number, t: number, dt: number, now: Date): void {
    if (!this.dragging) { this.vel *= Math.pow(0.04, dt); this.lon0 -= 0.2 * dt + this.vel; }
    const R = Math.min(w * 0.46, h * 0.4);
    const cx = w / 2, cy = h * 0.48;
    const ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
    const cl = Math.cos(this.lon0), sl = Math.sin(this.lon0);
    const view = (x: number, y: number, z: number, lift = 1): V => {
      const x0 = x * cl - z * sl, z0 = x * sl + z * cl;
      return [x0 * lift, (y * ct - z0 * st) * lift, (y * st + z0 * ct) * lift];
    };
    const sun = subsolar(now);

    // far side, faint
    setColor(cr, palette['red-2'], 0.1);
    for (const d of land) { const p = view(d.ux, d.uy, d.uz); if (p[2] < 0) cr.rectangle(cx + p[0] * R - 0.5, cy - p[1] * R - 0.5, 1, 1); }
    cr.fill();

    // the body
    cr.arc(cx, cy, R, 0, Math.PI * 2);
    setColor(cr, '#0A0000', 0.88);
    cr.fill();

    // graticule
    setColor(cr, palette['red-2'], 0.14);
    cr.setLineWidth(1);
    for (let lat = -60; lat <= 60; lat += 30) {
      let pen = false;
      for (let lo = -180; lo <= 180; lo += 6) {
        const p = view(Math.cos(lat * rad) * Math.sin(lo * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lo * rad));
        if (p[2] < 0) { pen = false; continue; }
        if (pen) cr.lineTo(cx + p[0] * R, cy - p[1] * R); else cr.moveTo(cx + p[0] * R, cy - p[1] * R);
        pen = true;
      }
    }
    for (let lo = -180; lo < 180; lo += 30) {
      let pen = false;
      for (let lat = -84; lat <= 84; lat += 6) {
        const p = view(Math.cos(lat * rad) * Math.sin(lo * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lo * rad));
        if (p[2] < 0) { pen = false; continue; }
        if (pen) cr.lineTo(cx + p[0] * R, cy - p[1] * R); else cr.moveTo(cx + p[0] * R, cy - p[1] * R);
        pen = true;
      }
    }
    cr.stroke();

    // land: day side bright, night side dim. Dots are batched by brightness, so this is a handful of fills.
    const buckets: number[][] = Array.from({ length: 6 }, () => []);
    const hots: number[] = [];
    for (const d of land) {
      const p = view(d.ux, d.uy, d.uz);
      if (p[2] < 0) continue;
      const lit = daylight(d.lat, d.lon, sun) > 0;
      const b = Math.min(2, Math.floor(p[2] * 3)) + (lit ? 3 : 0);
      (d.hot ? hots : buckets[b]).push(cx + p[0] * R, cy - p[1] * R, 0.9 + p[2] * 1.2);
    }
    const shade: [number, number][] = [[0.14, 0.24], [0.2, 0.34], [0.26, 0.46], [0.34, 0.55], [0.55, 0.78], [0.72, 0.95]];
    buckets.forEach((pts, b) => {
      setColor(cr, palette.ink, b < 3 ? shade[b][0] : shade[b][1]);
      for (let i = 0; i < pts.length; i += 3) cr.rectangle(pts[i] - pts[i + 2] / 2, pts[i + 1] - pts[i + 2] / 2, pts[i + 2], pts[i + 2]);
      cr.fill();
    });
    setColor(cr, palette['red-2'], 0.8);
    for (let i = 0; i < hots.length; i += 3) cr.rectangle(hots[i] - hots[i + 2] / 2, hots[i + 1] - hots[i + 2] / 2, hots[i + 2], hots[i + 2]);
    cr.fill();

    // the arc between the two places, with a packet travelling it
    const a = unit(DHAKA), b = unit(WUHAN);
    const omega = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    const along = (k: number): V => {
      const s1 = Math.sin((1 - k) * omega) / Math.sin(omega), s2 = Math.sin(k * omega) / Math.sin(omega);
      return view(a[0] * s1 + b[0] * s2, a[1] * s1 + b[1] * s2, a[2] * s1 + b[2] * s2, 1 + 0.2 * Math.sin(Math.PI * k));
    };
    let pen = false;
    for (let i = 0; i <= 40; i++) {
      const p = along(i / 40);
      if (p[2] < -0.05) { pen = false; continue; }
      if (pen) cr.lineTo(cx + p[0] * R, cy - p[1] * R); else cr.moveTo(cx + p[0] * R, cy - p[1] * R);
      pen = true;
    }
    glowStroke(cr, palette.red, 1.6, 0.95, 2);
    const packet = along((t * 0.32) % 1);
    if (packet[2] > -0.05) { cr.arc(cx + packet[0] * R, cy - packet[1] * R, 2.6, 0, Math.PI * 2); setColor(cr, '#FFFFFF'); cr.fill(); }

    // the two places: a plate, set off on the side away from the other one so it never sits on the arc
    const pts = [DHAKA, WUHAN].map((p) => { const v = view(...unit(p)); return { p, v, x: cx + v[0] * R, y: cy - v[1] * R }; });
    pts.forEach(({ p, v, x, y }, k) => {
      if (v[2] < 0.05) return;
      const o = pts[1 - k];
      let dx = x - o.x, dy = y - o.y;
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const vis = clamp(v[2] * 2);
      const pulse = (t * 0.9 + k * 0.5) % 1;
      cr.arc(x, y, 3 + pulse * 14, 0, Math.PI * 2); setColor(cr, palette.red, (1 - pulse) * vis); cr.setLineWidth(1); cr.stroke();
      cr.rectangle(x - 3.5, y - 3.5, 7, 7); setColor(cr, palette.red); cr.fill();
      const ex = x + dx * 22, ey = y + dy * 22 - 6;
      const pw = p.name.length * 9 + 14, ph = 24;
      const bx = dx < 0 ? ex - pw : ex, by = ey - ph / 2;
      cr.moveTo(x, y); cr.lineTo(ex, ey); setColor(cr, palette['red-2'], 0.9 * vis); cr.stroke();
      cr.rectangle(bx, by, pw, ph); setColor(cr, '#000000', 0.88 * vis); cr.fillPreserve(); setColor(cr, palette.red, vis); cr.stroke();
      text(cr, p.name, bx + 7, by + ph / 2, { px: 13, weight: 800, color: '#FFFFFF', alpha: vis, middle: true });
    });

    // the rim
    cr.arc(cx, cy, R, 0, Math.PI * 2);
    glowStroke(cr, palette['red-2'], 1.2, 0.7, 3);

    text(cr, `${DHAKA.lat.toFixed(2)}°N ${DHAKA.lon.toFixed(2)}°E  ⇄  ${WUHAN.lat.toFixed(2)}°N ${WUHAN.lon.toFixed(2)}°E`, 12, h - 34, { px: 11, color: palette.dim });
    text(cr, `${km.toLocaleString('en-US')} km apart · sun over ${Math.abs(sun.lat).toFixed(0)}°${sun.lat >= 0 ? 'N' : 'S'} ${Math.abs(sun.lon).toFixed(0)}°${sun.lon >= 0 ? 'E' : 'W'}`, 12, h - 18, { px: 11, color: palette['red-2'] });
  }
}
