// GTK silently drops CSS it does not understand. This loads the generated stylesheet and fails on any parse error,
// so an unsupported property (a filter, a conic gradient) cannot quietly delete a glow or a border.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';

Gtk.init_check([]);
const results: { name: string; ok: boolean; detail: string }[] = [];
const errors: string[] = [];
const css = new Gtk.CssProvider();
css.connect('parsing-error', (_p, section, error) => { errors.push(`line ${section.get_start_line() + 1}: ${error.message}`); });
const file = Gio.File.new_for_path(GLib.build_filenamev([GLib.getenv('PWD') ?? '.', 'shell', 'data', 'style.css']));
let loaded = true;
try { css.load_from_file(file); } catch (e) { loaded = false; errors.push(String(e)); }
results.push({ name: 'the generated stylesheet loads and parses with no errors', ok: loaded && errors.length === 0, detail: errors.join(' | ') });
const src = new TextDecoder().decode(file.load_contents(null)[1]);
results.push({ name: 'no unfilled token is left in the stylesheet', ok: !/\{\{|\}\}/.test(src), detail: '' });
const code = src.replace(/\/\*[\s\S]*?\*\//g, ''); // comments may name them
for (const bad of ['backdrop-filter', 'conic-gradient', 'clip-path', 'filter:']) results.push({ name: `the stylesheet does not use "${bad}" (GTK3 has no such thing)`, ok: !code.includes(bad), detail: '' });
print(JSON.stringify(results));
