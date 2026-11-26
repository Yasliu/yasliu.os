// Starts a mock Sway (i3-ipc) and a mock Hyprland (two sockets), runs the real adapters against them under gjs.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'yasliu-comp-'));
let failed = 0;
const ok = (c, label, extra = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${label}${c ? '' : '  ' + extra}`); if (!c) failed++; };

const bundle = join(tmp, 'compositor.gjs.js');
const b = spawnSync(join(ROOT, 'shell/node_modules/.bin/esbuild'), [join(ROOT, 'test/shell/compositor.gjs.ts'), '--bundle', '--format=esm', '--platform=neutral', '--external:gi://*', `--outfile=${bundle}`, '--log-level=warning'], { encoding: 'utf8' });
if (b.status !== 0) { console.error(b.stderr); process.exit(1); }

// async on purpose: the mock servers live in this process, so it must keep running while gjs talks to them
const runGjs = (env) => new Promise((resolve) => {
  const p = spawn('gjs', ['-m', bundle], { env: { ...process.env, ...env } });
  let stdout = '', stderr = '';
  p.stdout.on('data', (d) => (stdout += d)); p.stderr.on('data', (d) => (stderr += d));
  const t = setTimeout(() => p.kill(), 20000);
  p.on('close', () => { clearTimeout(t); resolve({ stdout, stderr }); });
});

// ───── mock Sway ─────
const cmds = join(tmp, 'sway.cmds');
const frame = (type, obj) => { const body = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)); const h = Buffer.alloc(14); h.write('i3-ipc', 0); h.writeUInt32LE(body.length, 6); h.writeUInt32LE(type, 10); return Buffer.concat([h, body]); };
const tree = { type: 'root', nodes: [{ type: 'output', name: 'DP-2', nodes: [
  { type: 'workspace', name: '1:code.ts', nodes: [{ id: 11, name: 'index.ts - Code', app_id: 'code', pid: 1, nodes: [], floating_nodes: [] }, { id: 12, name: 'term', app_id: 'foot', pid: 2, nodes: [], floating_nodes: [] }], floating_nodes: [] },
  { type: 'workspace', name: '2:web.html', nodes: [], floating_nodes: [{ id: 21, name: 'pop', app_id: 'brave-browser', pid: 3, nodes: [], floating_nodes: [] }] },
  { type: 'workspace', name: '5:tmp', nodes: [], floating_nodes: [] },
], floating_nodes: [] }, { type: 'output', name: '__i3', nodes: [{ type: 'workspace', name: '__i3_scratch', nodes: [], floating_nodes: [{ id: 99, name: 'scratch', app_id: 'scratchterm', pid: 9, nodes: [], floating_nodes: [] }] }], floating_nodes: [] }], floating_nodes: [] };
const swaySock = join(tmp, 'sway.sock');
const swaySrv = net.createServer((c) => {
  let buf = Buffer.alloc(0);
  c.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 14) {
      const len = buf.readUInt32LE(6), type = buf.readUInt32LE(10);
      if (buf.length < 14 + len) return;
      const payload = buf.subarray(14, 14 + len).toString(); buf = buf.subarray(14 + len);
      if (type === 1) c.write(frame(1, [{ name: '1:code.ts', output: 'DP-2', focused: true, visible: true, urgent: false }, { name: '2:web.html', output: 'DP-2', focused: false, visible: false, urgent: true }, { name: '5:tmp', output: 'DP-2', focused: false, visible: false, urgent: false }]));
      else if (type === 3) c.write(frame(3, [{ name: 'DP-2', active: true, focused: true, scale: 1.25, rect: { x: 0, y: 1080, width: 1536, height: 864 } }, { name: 'HDMI-A-1', active: false, rect: { x: 0, y: 0, width: 1920, height: 1080 } }]));
      else if (type === 4) c.write(frame(4, tree));
      else if (type === 0) { appendFileSync(cmds, payload + '\n'); c.write(frame(0, [{ success: true }])); }
      else if (type === 2) {
        c.write(frame(2, { success: true }));
        // events; the second one is split across two writes, and an event we do not care about is mixed in
        const ev = (t, o) => frame((0x80000000 | t) >>> 0, o);
        setTimeout(() => c.write(ev(0, { change: 'focus' })), 80);
        const split = ev(2, { change: 'resize' });
        setTimeout(() => c.write(split.subarray(0, 9)), 160);
        setTimeout(() => c.write(split.subarray(9)), 260);
        setTimeout(() => c.write(Buffer.concat([ev(5, { x: 1 }), ev(3, { change: 'new' })])), 340);
      }
    }
  });
});
await new Promise((r) => swaySrv.listen(swaySock, r));
let r = await runGjs({ TEST_COMPOSITOR: 'sway', SWAYSOCK: swaySock });
swaySrv.close();
let res = null; try { res = JSON.parse(r.stdout.trim().split('\n').pop()); } catch {}
ok(res, 'sway: adapter ran against the mock', r.stderr || r.stdout);
if (res) {
  ok(res.workspaces.length === 3 && res.workspaces[0].n === 1 && res.workspaces[0].focused, 'sway: workspaces map to our sheet numbers', JSON.stringify(res.workspaces));
  ok(res.workspaces[0].windows === 2 && res.workspaces[1].windows === 1 && res.workspaces[2].windows === 0, 'sway: window counts per workspace (floating counted, scratchpad not)', JSON.stringify(res.workspaces.map((w) => w.windows)));
  ok(res.workspaces[1].urgent === true, 'sway: urgent flag', '');
  ok(res.outputs.length === 1 && res.outputs[0].name === 'DP-2' && res.outputs[0].scale === 1.25 && res.outputs[0].w === 1536, 'sway: only active outputs, with logical size and scale', JSON.stringify(res.outputs));
  ok(res.windows.length === 3 && res.windows.some((w) => w.app === 'brave-browser' && w.workspace === '2:web.html'), 'sway: window list for the switcher', JSON.stringify(res.windows));
  ok(res.events.join() === 'workspace,mode,window', 'sway: events arrive, a split frame is reassembled, unknown events are ignored', res.events.join());
  const sent = readFileSync(cmds, 'utf8').trim().split('\n');
  ok(sent.includes('workspace "3:chat.log"') && sent.includes('[con_id=77] focus'), 'sway: focus commands are the right IPC strings', sent.join(' | '));
}

// ───── mock Hyprland ─────
const hdir = join(tmp, 'hypr'); mkdirSync(hdir);
const hcmds = join(tmp, 'hypr.cmds'); writeFileSync(hcmds, '');
const answers = {
  'j/workspaces': [{ id: 1, name: 'code.ts', monitor: 'DP-2', windows: 2 }, { id: 2, name: 'web.html', monitor: 'HDMI-A-1', windows: 0 }, { id: -99, name: 'special:scratch', monitor: 'DP-2', windows: 1 }],
  'j/activeworkspace': { id: 1, name: 'code.ts' },
  'j/monitors': [{ name: 'DP-2', x: 0, y: 1080, width: 1920, height: 1080, scale: 1.25, focused: true, activeWorkspace: { id: 1 } }, { name: 'HDMI-A-1', x: 0, y: 0, width: 1920, height: 1080, scale: 1, focused: false, activeWorkspace: { id: 2 } }],
  'j/clients': [{ address: '0xabc', title: 'index.ts', class: 'Code', workspace: { name: 'code.ts' }, mapped: true }, { address: '0xdef', title: 'ghost', class: 'x', workspace: { name: 'tmp' }, mapped: false }],
};
const reqSrv = net.createServer((c) => c.on('data', (d) => { const q = d.toString(); if (q.startsWith('dispatch')) { appendFileSync(hcmds, q + '\n'); c.end('ok'); } else c.end(JSON.stringify(answers[q] ?? [])); }));
const evSrv = net.createServer((c) => { setTimeout(() => c.write('workspacev2>>2,web.html\nsubmap>>resize\nactivewindow>>foo,bar\nopenwindow>>0xabc,1,Code,x\n'), 120); });
await new Promise((r) => reqSrv.listen(join(hdir, '.socket.sock'), r));
await new Promise((r) => evSrv.listen(join(hdir, '.socket2.sock'), r));
r = await runGjs({ TEST_COMPOSITOR: 'hyprland', HYPR_DIR: hdir });
reqSrv.close(); evSrv.close();
res = null; try { res = JSON.parse(r.stdout.trim().split('\n').pop()); } catch {}
ok(res, 'hyprland: adapter ran against the mock', r.stderr || r.stdout);
if (res) {
  ok(res.workspaces.length === 2 && res.workspaces[0].n === 1 && res.workspaces[0].focused && res.workspaces[0].windows === 2, 'hyprland: workspaces (special ones left out)', JSON.stringify(res.workspaces));
  ok(res.workspaces[1].visible === true && res.workspaces[1].focused === false, 'hyprland: visible on another monitor but not focused', JSON.stringify(res.workspaces[1]));
  ok(res.outputs[0].w === 1536 && res.outputs[0].h === 864, 'hyprland: physical size divided by scale gives logical size', JSON.stringify(res.outputs[0]));
  ok(res.windows.length === 1 && res.windows[0].app === 'Code', 'hyprland: unmapped windows are skipped', JSON.stringify(res.windows));
  ok(res.events.join() === 'workspace,mode,window,window' || res.events.join() === 'workspace,mode,window', 'hyprland: event lines become workspace/mode/window', res.events.join());
  const sent = readFileSync(hcmds, 'utf8').trim().split('\n');
  ok(sent.includes('dispatch hl.dsp.focus({ workspace = "name:chat.log" })') && sent.includes('dispatch hl.dsp.focus({ window = "address:0xabc" })'), 'hyprland: dispatchers are Lua, as 0.55+ expects', sent.join(' | '));
}
console.log(failed ? `\n${failed} compositor test(s) failed` : '\nall compositor tests passed');
process.exit(failed ? 1 : 0);
