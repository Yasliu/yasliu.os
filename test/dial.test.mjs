import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(mkdtempSync(join(tmpdir(), 'yasliu-dial-')), 'dial.js');
const b = spawnSync(join(ROOT, 'shell/node_modules/.bin/esbuild'), [join(ROOT, 'test/shell/dial.gjs.ts'), '--bundle', '--format=esm', '--platform=neutral', '--target=esnext', '--external:gi://*', '--external:cairo', '--external:system', `--outfile=${out}`, '--log-level=warning'], { encoding: 'utf8' });
if (b.status !== 0) { console.error(b.stderr); process.exit(1); }
const r = spawnSync('gjs', ['-m', out], { env: { ...process.env, YASLIU_HEADLESS: '1' }, encoding: 'utf8', timeout: 60000 });
let list = null; try { list = JSON.parse(r.stdout.trim().split('\n').pop()); } catch {}
if (!list) { console.error('dial test did not report:', r.stderr || r.stdout); process.exit(1); }
let failed = 0;
for (const t of list) { console.log(`${t.ok ? 'ok  ' : 'FAIL'} ${t.name}${t.ok ? '' : '  ' + t.detail}`); if (!t.ok) failed++; }
console.log(failed ? `\n${failed} dial test(s) failed` : '\nall dial tests passed');
process.exit(failed ? 1 : 0);
