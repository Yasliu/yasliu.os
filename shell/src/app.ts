import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import Gdk from 'gi://Gdk?version=3.0';
import { connect, type Compositor } from './compositor/index.js';
import { DialController } from './ui/dial-controller.js';

/**
 * One process holds every summoned thing. The compositor's keybinds (and the bar's buttons) reach it with
 *     gapplication action os.yasliu.Shell <action> [parameter]
 * which is D-Bus, so there is no socket of our own, no polling, and a second launch just reaches the first.
 */
export class Shell {
  readonly app: Gtk.Application;
  readonly comp: Compositor;
  readonly dial: DialController;
  private actions = new Map<string, (arg?: GLib.Variant) => void>();

  constructor() {
    this.app = new Gtk.Application({ application_id: 'os.yasliu.Shell', flags: Gio.ApplicationFlags.DEFAULT_FLAGS });
    this.comp = connect();
    this.dial = new DialController(this.comp);
    this.app.connect('startup', () => this.startup());
    this.app.connect('activate', () => {});
  }

  /** Register a D-Bus action. `type` is a GVariant type string ('i' for an int, 's' for a string); omit for none. */
  private action(name: string, fn: (arg?: GLib.Variant) => void, type?: string): void {
    const a = new Gio.SimpleAction({ name, parameter_type: type ? new GLib.VariantType(type) : null });
    a.connect('activate', (_a, param) => fn(param ?? undefined));
    this.app.add_action(a);
    this.actions.set(name, fn);
  }

  private startup(): void {
    this.app.hold(); // no window is open most of the time; do not exit
    this.loadCss();
    this.action('roll', (p) => this.dial.roll(p?.get_int32() ?? 1), 'i');
    this.action('toggle-dial', () => this.dial.toggle());
    this.action('quit', () => this.app.quit());
  }

  private loadCss(): void {
    const css = new Gtk.CssProvider();
    try {
      // dist/shell.js sits next to data/ both in the repo and in ~/.config/yasliu-os/shell
      css.load_from_file(Gio.File.new_for_uri(import.meta.url).get_parent()!.get_parent()!.get_child('data').get_child('style.css'));
    } catch (e) {
      console.error(`style.css: ${e}`);
    }
    const screen = Gdk.Screen.get_default();
    if (screen) Gtk.StyleContext.add_provider_for_screen(screen, css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
  }

  run(argv: string[]): number { return this.app.run(argv); }
}
