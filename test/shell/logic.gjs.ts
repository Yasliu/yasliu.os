// Pure-logic tests, run under gjs so they can read this machine's real /proc files.
import GLib from 'gi://GLib';
import { calc, formatNumber } from '../../shell/src/logic/calc.js';
import { dayProgress, hm } from '../../shell/src/logic/clock.js';
import { fuzzy, rank } from '../../shell/src/logic/fuzzy.js';
import { highlight, parseInput, POWER } from '../../shell/src/logic/launcher.js';
import { parseBluetooth, parseBrightness, parseDnd, parseProfile, parseRadio, parseWifi, parseWpctl } from '../../shell/src/logic/quick.js';
import { cpuPercent, bytes, parseCpu, parseMem, parseNet, topByMemory } from '../../shell/src/logic/system.js';
import { daylight, subsolar } from '../../shell/src/logic/sun.js';
import { add, makeNow, nowTask, parseTasks, remove, toggle } from '../../shell/src/logic/tasks.js';

const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = ''): void => { results.push({ name, ok, detail }); };
const read = (p: string): string => new TextDecoder().decode(GLib.file_get_contents(p)[1]);
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

// ── tasks ──
const md = '# today\n\n- [x] merge redesign\n- [ ] fix the arrow\n  * [ ] indented star\nnot a task\n- [ ] push the spec\n';
let t = parseTasks(md);
check('tasks: finds all three kinds of line and skips the rest', t.length === 4 && t[0].done && t[2].text === 'indented star', JSON.stringify(t));
check('tasks: the first unchecked one is "now"', nowTask(t)?.text === 'fix the arrow');
check('tasks: toggling flips one box and nothing else', toggle(md, 3).split('\n')[3] === '- [x] fix the arrow' && toggle(md, 3).split('\n').length === md.split('\n').length);
check('tasks: toggling a line that is not a task does nothing', toggle(md, 5) === md && toggle(md, 99) === md);
check('tasks: adding appends a task and keeps the file ending in a newline', add(md, '  new   thing ').endsWith('- [ ] new thing\n') && add('- [ ] a', 'b') === '- [ ] a\n- [ ] b\n');
check('tasks: an empty task is not added', add(md, '   ') === md);
check('tasks: removing takes out the one line', remove(md, 3).split('\n').length === md.split('\n').length - 1 && !remove(md, 3).includes('fix the arrow'));
const promoted = makeNow(md, 6);
check('tasks: "make now" moves a task above the first open one', nowTask(parseTasks(promoted))?.text === 'push the spec' && parseTasks(promoted).length === 4, promoted);
check('tasks: making the current "now" task now changes nothing', makeNow(md, 3) === md);
const reopened = makeNow('- [ ] a\n- [x] b\n', 1);
check('tasks: making a done task "now" reopens it', nowTask(parseTasks(reopened))?.text === 'b', reopened);

// ── fuzzy ──
check('fuzzy: letters must be present in order', fuzzy('vsc', 'Visual Studio Code') !== null && fuzzy('cvs', 'Visual Studio Code') === null);
check('fuzzy: word starts beat scattered letters', (fuzzy('vsc', 'Visual Studio Code')?.score ?? 0) > (fuzzy('vsc', 'divisive scrub cave')?.score ?? 0));
check('fuzzy: a run beats a scatter', (fuzzy('code', 'Code')?.score ?? 0) > (fuzzy('code', 'Cool old dream eel')?.score ?? 0));
check('fuzzy: matched positions are reported for highlighting', JSON.stringify(fuzzy('vsc', 'Visual Studio Code')?.positions) === '[0,7,14]', JSON.stringify(fuzzy('vsc', 'Visual Studio Code')));
const apps = ['Files', 'Firefox', 'Fonts', 'Visual Studio Code', 'Brave Web Browser'];
check('fuzzy: ranking puts the best first', rank('brave', apps, (a) => a)[0]?.item === 'Brave Web Browser' && rank('code', apps, (a) => a)[0]?.item === 'Visual Studio Code');
check('fuzzy: nothing matches nothing', rank('zzz', apps, (a) => a).length === 0);

// ── calc ──
const C: [string, number | null][] = [['1+2*3', 7], ['(1+2)*3', 9], ['2^3^2', 512], ['-2^2', -4], ['10/4', 2.5], ['7%3', 1], ['2*pi', 2 * Math.PI], ['sqrt(16)+1', 5], ['1.5e3+1', 1501], ['  3 × 4 ', 12], ['1/0', null], ['2+', null], ['abc', null], ['process.exit()', null], ['(1', null], ['', null], ['1 2', null]];
for (const [src, want] of C) { const got = calc(src); check(`calc: ${JSON.stringify(src)} = ${want}`, want === null ? got === null : got !== null && near(got, want, 1e-9), String(got)); }
check('calc: float noise is trimmed', formatNumber(0.1 + 0.2) === '0.3' && formatNumber(1234.5) === '1234.5');

// ── system: against this machine's real files ──
const cpu1 = parseCpu(read('/proc/stat'));
GLib.usleep(120000);
const cpu2 = parseCpu(read('/proc/stat'));
check('system: /proc/stat parses', !!cpu1 && !!cpu2 && cpu2.total > cpu1.total, JSON.stringify([cpu1, cpu2]));
const pct = cpu1 && cpu2 ? cpuPercent(cpu1, cpu2) : -1;
check('system: cpu percent is a percentage', pct >= 0 && pct <= 100, String(pct));
check('system: cpu percent with no time passed is 0, not NaN', cpu1 !== null && cpuPercent(cpu1, cpu1) === 0);
const mem = parseMem(read('/proc/meminfo'));
check('system: /proc/meminfo parses to sensible bytes', !!mem && mem.total > 1e9 && mem.used > 0 && mem.used < mem.total && mem.swapUsed >= 0, JSON.stringify(mem));
const net = parseNet(read('/proc/net/dev'));
check('system: /proc/net/dev sums interfaces and skips loopback', net.rx > 0 && net.tx >= 0);
check('system: loopback is really skipped', parseNet('h1\nh2\n lo: 100 0 0 0 0 0 0 0 999 0\neth0: 5 0 0 0 0 0 0 0 7 0\n').rx === 5);
const top = topByMemory([{ comm: 'brave', rssKb: 100 }, { comm: 'brave', rssKb: 200 }, { comm: 'code', rssKb: 250 }, { comm: 'foot', rssKb: 10 }], 2);
check('system: processes are grouped by name before ranking', top[0].comm === 'brave' && top[0].bytes === 300 * 1024 && top.length === 2, JSON.stringify(top));
check('system: byte formatting', bytes(512) === '512B' && bytes(1536) === '1.5K' && bytes(8.6 * 1024 ** 3) === '8.6G' && bytes(123 * 1024 ** 2) === '123M', [bytes(512), bytes(1536), bytes(8.6 * 1024 ** 3)].join());

// ── sun / day-night ──
const jun = subsolar(new Date('2026-06-21T12:00:00Z'));
check('sun: June solstice, the sun is over the Tropic of Cancer', near(jun.lat, 23.4, 0.7) && near(jun.lon, 0, 4), JSON.stringify(jun));
check('sun: December solstice, over the Tropic of Capricorn', near(subsolar(new Date('2026-12-21T12:00:00Z')).lat, -23.4, 0.7));
check('sun: March equinox, over the equator', near(subsolar(new Date('2026-03-20T12:00:00Z')).lat, 0, 1.2));
const sun6 = subsolar(new Date('2026-11-26T06:00:00Z'));
check('sun: 06:00 UTC is local noon in Dhaka (UTC+6)', near(sun6.lon, 90, 6), JSON.stringify(sun6));
check('sun: so Dhaka is in daylight then, and the antipode is in night', daylight(23.8, 90.4, sun6) > 0.6 && daylight(-sun6.lat, sun6.lon + 180, sun6) < -0.99);
check('sun: at 18:00 UTC it is night in Dhaka', daylight(23.8, 90.4, subsolar(new Date('2026-11-26T18:00:00Z'))) < -0.8);

// ── day progress (same numbers as the bar script's tests) ──
const at = (h: number, m = 0): Date => new Date(2026, 10, 26, h, m, 0);
check('day: 0% before the day starts', dayProgress(at(6), '07:00', '23:00').pct === 0);
check('day: 50% at 15:00, with 8h left', dayProgress(at(15), '07:00', '23:00').pct === 50 && hm(dayProgress(at(15), '07:00', '23:00').minutesLeft) === '8h00m');
check('day: not late at 22:59, late and capped at 23:30', !dayProgress(at(22, 59), '07:00', '23:00').late && dayProgress(at(23, 30), '07:00', '23:00').late && dayProgress(at(23, 30), '07:00', '23:00').pct === 100);
check('day: the block bar has seven cells', [...dayProgress(at(15), '07:00', '23:00').text].length === 7 && dayProgress(at(15), '07:00', '23:00').text === '▰▰▰▰▱▱▱');

// ── the command line grammar ──
const pi = (s: string) => JSON.stringify(parseInput(s));
check('launcher: plain text searches apps', pi('vsc') === '{"mode":"apps","query":"vsc"}');
check('launcher: "w " searches windows, "c " the clipboard, "t " adds a task, "p " is power', parseInput('w brave').mode === 'windows' && parseInput('c foo').mode === 'clipboard' && parseInput('t buy milk').query === 'buy milk' && parseInput('p ').mode === 'power');
check('launcher: "=" is the calculator, with or without a space', parseInput('=1+2').mode === 'calc' && parseInput('= 1 + 2').query === '1 + 2');
check('launcher: a word that merely starts with a prefix letter is still an app search', parseInput('word').mode === 'apps' && parseInput('print').mode === 'apps' && parseInput('wb').mode === 'apps');
check('launcher: leading space is ignored', parseInput('  w x').mode === 'windows');
check('launcher: highlighting wraps the matched letters', highlight('abc', [0, 2], '<b>', '</b>') === '<b>a</b>b<b>c</b>', highlight('abc', [0, 2], '<b>', '</b>'));
check('launcher: highlighting escapes markup in a hostile window title', !highlight('<script>&"x"', [1]).includes('<script>') && highlight('a<b', []) === 'a&lt;b');
check('launcher: logging out and powering off ask twice; locking does not', POWER.find((p) => p.id === 'poweroff')!.confirm && POWER.find((p) => p.id === 'logout')!.confirm && !POWER.find((p) => p.id === 'lock')!.confirm);

// ── quick settings parsers (sample output in each tool's real format) ──
check('wpctl: volume', parseWpctl('Volume: 0.45\n')?.volume === 0.45 && parseWpctl('Volume: 0.45 [MUTED]\n')?.muted === true && parseWpctl('garbage') === null);
check('brightnessctl: percentage is the fourth field', parseBrightness('amdgpu_bl0,backlight,102,40%,255\n') === 40 && parseBrightness('') === null);
const wifi = parseWifi('*:Home Net:78:WPA2\n:Cafe\\:Free:45:\n::50:WPA2\n:Home Net:90:WPA2\n:Neighbour:30:WPA1 WPA2\n');
check('nmcli: in-use network first, strongest copy kept, hidden ones dropped', wifi.length === 3 && wifi[0].ssid === 'Home Net' && wifi[0].inUse && wifi[0].signal === 78, JSON.stringify(wifi));
check('nmcli: an escaped colon in a name survives, and open networks are not "secure"', wifi.some((n) => n.ssid === 'Cafe:Free' && !n.secure) && wifi.find((n) => n.ssid === 'Neighbour')!.secure, JSON.stringify(wifi));
check('radio, bluetooth, do-not-disturb, power profile', parseRadio('enabled\n') && !parseRadio('disabled') && parseBluetooth('Controller AA\n\tPowered: yes\n') && !parseBluetooth('Powered: no') && parseDnd('default\ndo-not-disturb\n') && !parseDnd('default\n') && parseProfile('balanced\n') === 'balanced' && parseProfile('weird') === null);

print(JSON.stringify(results));
