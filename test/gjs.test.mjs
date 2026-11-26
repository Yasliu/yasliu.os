// Bundles test/shell/<name>.gjs.ts for gjs and runs it headless, then prints what it reported.
//   node test/gjs.test.mjs dial logic css
// Each test program prints one JSON line: [{ name, ok, detail }, ...].
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const names = process.argv.slice(2);
let failed = 0;
for (const name of names.length ? names : ['logic', 'css', 'dial']) {
  const out = join(mkdtempSync(join(tmpdir(), `yasliu-${name}-`)), `${name}.js`);
  const b = spawnSync(join(ROOT, 'shell/node_modules/.bin/esbuild'), [join(ROOT, `test/shell/${name}.gjs.ts`), '--bundle', '--format=esm', '--platform=neutral', '--target=esnext', '--external:gi://*', '--external:cairo', '--external:system', `--outfile=${out}`, '--log-level=warning'], { encoding: 'utf8' });
  if (b.status !== 0) { console.error(b.stderr); process.exit(1); }
  const r = spawnSync('gjs', ['-m', out], { env: { ...process.env, YASLIU_HEADLESS: '1' }, encoding: 'utf8', timeout: 90000, cwd: ROOT });
  let list = null;
  try { list = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* reported below */ }
  if (!list) { console.error(`${name}: the test program did not report (exit ${r.status}, signal ${r.signal})\n${r.stderr || r.stdout}`); failed++; continue; }
  for (const t of list) { console.log(`${t.ok ? 'ok  ' : 'FAIL'} ${name}: ${t.name}${t.ok ? '' : '  ' + t.detail}`); if (!t.ok) failed++; }
}
console.log(failed ? `\n${failed} test(s) failed` : '\nall gjs tests passed');
process.exit(failed ? 1 : 0);
