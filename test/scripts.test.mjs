// Runs the bar scripts against fake swaymsg / waybar / date and checks what they print.
// The seeded scripts built JSON with printf and broke on any quote or backslash; every case here is valid JSON or the test fails.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'yasliu-test-'));
const bin = join(tmp, 'bin');
spawnSync('mkdir', ['-p', bin]);
const fake = (name, body) => { writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`); chmodSync(join(bin, name), 0o755); };
let failed = 0;
const ok = (cond, label, extra = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}${cond ? '' : '  ' + extra}`); if (!cond) failed++; };

const run = (script, env = {}, args = []) => spawnSync('sh', [join(ROOT, 'scripts', script), ...args], {
  env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, YASLIU_OS: ROOT, HOME: tmp, XDG_RUNTIME_DIR: tmp, ...env }, encoding: 'utf8', timeout: 10000,
});
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };

// ── now-task ──
const tasks = (body) => { writeFileSync(join(tmp, 'tasks.md'), body); return run('now-task.sh', { TASKS_FILE: join(tmp, 'tasks.md') }); };
let r = tasks('- [x] done\n- [ ] fix "the" arrow\\line\n- [ ] second\n');
let j = json(r.stdout);
ok(j && j.text === '▸ fix "the" arrow\\line', 'now-task: quotes and a backslash survive', r.stdout);
ok(j && j.tooltip.includes('2 open'), 'now-task: counts the open tasks', r.stdout);
r = tasks('- [ ] 日本語のタスクがとても長いのでここで切り捨てられるはずです、ええ\n');
j = json(r.stdout);
ok(j && [...j.text].length === 2 + 24 + 1, 'now-task: truncates by characters, not bytes', r.stdout);
r = tasks('- [x] only done\n'); ok(json(r.stdout)?.text === 'all clear', 'now-task: all clear when nothing is open', r.stdout);
r = run('now-task.sh', { TASKS_FILE: join(tmp, 'missing.md') }); ok(json(r.stdout)?.class === 'empty', 'now-task: no file is not an error', r.stdout);
r = tasks('  * [ ] starred and indented\n'); ok(json(r.stdout)?.text === '▸ starred and indented', 'now-task: accepts "* [ ]" and indentation', r.stdout);

// ── day-progress (fake `date` so the clock can be set) ──
fake('date', `case "$*" in *"-d today"*) exec /bin/date -d "$(echo "$*" | sed 's/.*-d //; s/ +%s//')" +%s ;; "+%s") echo "$FAKE_NOW" ;; *) exec /bin/date "$@" ;; esac`);
const at = (hhmm) => String(Math.floor(new Date(`2026-11-26T${hhmm}:00`).getTime() / 1000));
const day = (hhmm) => json(run('day-progress.sh', { FAKE_NOW: at(hhmm) }).stdout);
ok(day('06:00')?.text === 'day ▱▱▱▱▱▱▱ 0%', 'day-progress: 0% before the day starts', JSON.stringify(day('06:00')));
ok(day('15:00')?.text.endsWith('50%') && day('15:00').text.includes('▰▰▰▰'), 'day-progress: 50% at 15:00', JSON.stringify(day('15:00')));
ok(day('22:59')?.class === '', 'day-progress: not late at 22:59', JSON.stringify(day('22:59')));
ok(day('23:30')?.class === 'late' && day('23:30').text.endsWith('100%'), 'day-progress: late and capped at 100% after 23:00', JSON.stringify(day('23:30')));

// ── bars.sh: which screen gets which bar ──
const outputs = (names) => JSON.stringify(names.map((name) => ({ name, active: true })));
const barsRun = (names, comp = 'sway') => {
  fake('swaymsg', `echo '${outputs(names)}'`);
  fake('hyprctl', `echo '${JSON.stringify(names.map((name) => ({ name })))}'`);
  fake('pkill', 'exit 0');
  fake('waybar', `printf '%s\\n' "$@" > "${tmp}/waybar.args"`);
  const env = comp === 'sway' ? { SWAYSOCK: '/x', HYPRLAND_INSTANCE_SIGNATURE: '' } : { SWAYSOCK: '', HYPRLAND_INSTANCE_SIGNATURE: 'sig' };
  const res = run('bars.sh', env);
  return { res, cfg: json(readFileSync(join(tmp, 'yasliu-waybar.json'), 'utf8')) };
};
let b = barsRun(['HDMI-A-1', 'DP-2', 'eDP-1']);
ok(b.cfg.length === 2 && b.cfg[0].name === 'full' && b.cfg[0].output[0] === 'DP-2', 'bars: docked → full bar on DP-2', JSON.stringify(b.cfg.map((c) => [c.name, c.output])));
ok(JSON.stringify(b.cfg[1].output) === '["HDMI-A-1","eDP-1"]', 'bars: docked → slim bar on the other two', JSON.stringify(b.cfg[1].output));
b = barsRun(['eDP-1']);
ok(b.cfg.length === 1 && b.cfg[0].output[0] === 'eDP-1', 'bars: laptop alone → one full bar on eDP-1', JSON.stringify(b.cfg.map((c) => [c.name, c.output])));
b = barsRun(['DP-2', 'HDMI-A-1'], 'hyprland');
ok(b.cfg[0].name === 'full' && b.cfg[0]['hyprland/workspaces'] !== undefined, 'bars: Hyprland gets the hyprland/* modules', Object.keys(b.cfg[0]).join());
ok(readFileSync(join(tmp, 'waybar.args'), 'utf8').includes('style.css'), 'bars: waybar is started with the generated style', '');

// ── mode chip ──
fake('swaymsg', `printf '%s\\n' '{"change":"resize"}' '{"change":"default"}' '{"change":"we ird\\"mode"}'`);
r = run('mode-sway.sh');
const lines = r.stdout.trim().split('\n').map(json);
ok(lines.length === 4 && lines[0].text === 'NORMAL' && lines[1].text === 'RESIZE' && lines[2].text === 'NORMAL', 'mode (sway): NORMAL → RESIZE → NORMAL', r.stdout);
ok(lines[3]?.text === 'WE IRD"MODE', 'mode (sway): an odd mode name is still valid JSON', r.stdout);

// ── the keys sheet only lists keys that are really bound ──
const tokens = JSON.parse(readFileSync(join(ROOT, 'tokens/tokens.json'), 'utf8'));
const swayCfg = readFileSync(join(ROOT, 'sway/config'), 'utf8');
const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\$]/g, '\\$&');
const unbound = tokens.binds.filter((b) => b.sway && !new RegExp(`^bindsym(?: --[\\w-]+)* ${escapeRe(b.sway)} `, 'm').test(swayCfg)).map((b) => b.keys);
ok(unbound.length === 0, 'keys sheet: every documented key is bound in sway/config', unbound.join(', '));

console.log(failed ? `\n${failed} script test(s) failed` : '\nall script tests passed');
process.exit(failed ? 1 : 0);
