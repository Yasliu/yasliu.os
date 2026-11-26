// Runs under gjs with YASLIU_HEADLESS=1 (surfaces are offscreen, nothing appears on a real screen).
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor, OutputRect, ToplevelInfo, Workspace } from '../../shell/src/compositor/types.js';
import { workspaces as sheets } from '../../shell/src/tokens.js';
import { DialController } from '../../shell/src/ui/dial-controller.js';
import { DialModel } from '../../shell/src/ui/dial-model.js';
import { itemAt, layoutDial } from '../../shell/src/ui/dial.js';

Gtk.init_check([]);
const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = ''): void => { results.push({ name, ok, detail }); };
const pump = (ms: number): void => { const end = GLib.get_monotonic_time() + ms * 1000; while (GLib.get_monotonic_time() < end) { GLib.MainContext.default().iteration(false); GLib.usleep(1500); } };

// ── the spring ──
{
  const m = new DialModel(5);
  m.to(2);
  let t = 0, max = 0, settledAt = -1;
  while (t < 3) { m.step(1 / 60); t += 1 / 60; max = Math.max(max, m.pos); if (settledAt < 0 && !m.moving) settledAt = t; }
  check('model: overshoots the target a little (like the wheel did), then settles', max > 2.02 && max < 2.35 && m.pos === 2, `max ${max.toFixed(3)}`);
  check('model: settles in under 1.2 s', settledAt > 0 && settledAt < 1.2, `settled at ${settledAt.toFixed(2)}s`);
  check('model: costs nothing at rest', !m.moving);
  m.to(99); check('model: the target is clamped to the last workspace', m.target === 4);
  m.to(-3); check('model: ... and to the first', m.target === 0);
  const big = new DialModel(5); big.to(4); big.step(5); check('model: a very long frame does not blow up', Number.isFinite(big.pos) && big.pos < 6, String(big.pos));
}

// ── geometry and hit-testing ──
{
  const g = layoutDial(380, 864, 5, 2);
  const open = g.placed[2];
  check('layout: the open workspace is level with the notch', Math.abs(open.y - 432) < 0.01 && Math.abs(open.x - g.rim) < 0.01, `${open.x},${open.y}`);
  check('layout: neighbours stand clear above and below', g.placed[1].y < open.y - 40 && g.placed[3].y > open.y + 40);
  check('layout: you hit the item you see', itemAt(g, open.x, open.y) === 2 && itemAt(g, g.placed[3].x, g.placed[3].y) === 3 && itemAt(g, 360, 40) === -1);
}

// ── the controller, through a mock compositor ──
class Mock implements Compositor {
  readonly kind = 'sway' as const;
  calls: string[] = [];
  cur = 1;
  workspaces(): Workspace[] { return sheets.map((s) => ({ name: s.full, n: s.n, output: s.home, focused: s.n === this.cur, visible: s.n === this.cur, urgent: false, windows: s.n === 1 ? 2 : 0 })); }
  outputs(): OutputRect[] { return [{ name: 'DP-2', x: 0, y: 0, w: 1536, h: 864, scale: 1.25, focused: true }]; }
  windows(): ToplevelInfo[] { return []; }
  focusWorkspace(name: string): void { this.calls.push(name); this.cur = Number(name.split(':')[0]); }
  focusWindow(): void {}
  exit(): void {}
  subscribe(): void {}
  close(): void {}
}
{
  const mock = new Mock();
  const dial = new DialController(mock);
  check('controller: not on screen until summoned', !dial.visible);
  dial.roll(1);
  check('controller: Super+scroll down focuses the next workspace and shows the HUD', mock.calls.join() === '2:web.html' && dial.visible, mock.calls.join());
  dial.roll(1); dial.roll(1);
  check('controller: three notches are three workspaces, in order', mock.calls.join() === '2:web.html,3:chat.log,4:make.png', mock.calls.join());
  dial.roll(1); dial.roll(1); dial.roll(1);
  check('controller: it stops at the last workspace (no wrap)', mock.calls.join().endsWith('5:tmp') && mock.calls.length === 4, mock.calls.join());
  dial.roll(-1);
  check('controller: and rolls back', mock.calls[mock.calls.length - 1] === '4:make.png');
  pump(300);
  check('controller: still showing 300 ms after the last notch', dial.visible);
  pump(1300);
  check('controller: gone 900 ms + fade after the last notch, and its window destroyed', !dial.visible);

  mock.calls = []; mock.cur = 1;
  dial.roll(-1);
  check('controller: rolling up on the first workspace changes nothing', mock.calls.length === 0 && dial.visible);
  pump(1500);
  dial.toggle();
  pump(1400);
  check('controller: Super+W pins it: still there well after the HUD time', dial.visible);
  dial.toggle();
  pump(400);
  check('controller: Super+W again puts it away', !dial.visible);
}

print(JSON.stringify(results));
