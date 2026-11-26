import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import Gdk from 'gi://Gdk?version=3.0';
import { connect, type Compositor } from './compositor/index.js';
import { SystemService } from './services/system-service.js';
import { TasksStore } from './services/tasks-store.js';
import { Dashboard } from './ui/dashboard.js';
import { DialController } from './ui/dial-controller.js';
import { KeysSheet } from './ui/keys.js';
import { Launcher } from './ui/launcher.js';
import { QuickSettings } from './ui/quick.js';
import { TasksPopup } from './ui/tasks-popup.js';

/**
 * One process holds every summoned thing. The compositor's keybinds (and the bar's buttons) reach it with
 *     gapplication action os.yasliu.Shell <action> [parameter]
 * which is D-Bus, so there is no socket of our own, no polling, and a second launch just reaches the first.
 * Nothing is on screen at rest: each surface is built when summoned and destroyed when put away.
 */
export class Shell {
  readonly app: Gtk.Application;
  readonly comp: Compositor;
  private dial: DialController;
  private dashboard: Dashboard;
  private launcher: Launcher;
  private tasksPopup: TasksPopup;
  private quick: QuickSettings;
  private keys: KeysSheet;

  constructor() {
    this.app = new Gtk.Application({ application_id: 'os.yasliu.Shell', flags: Gio.ApplicationFlags.DEFAULT_FLAGS });
    this.comp = connect();
    const osDir = GLib.getenv('YASLIU_OS') ?? GLib.build_filenamev([GLib.get_home_dir(), '.config', 'yasliu-os']);
    const tasks = new TasksStore();
    const system = new SystemService();
    this.dial = new DialController(this.comp);
    this.dashboard = new Dashboard(this.comp, tasks, system);
    this.launcher = new Launcher(this.comp, tasks, osDir);
    this.tasksPopup = new TasksPopup(this.comp, tasks);
    this.quick = new QuickSettings(this.comp, osDir);
    this.keys = new KeysSheet(this.comp);
    this.app.connect('startup', () => this.startup());
    this.app.connect('activate', () => {});
  }

  /** Register a D-Bus action. `type` is a GVariant type string ('i' for an int); omit for none. */
  private action(name: string, fn: (arg?: GLib.Variant) => void, type?: string): void {
    const a = new Gio.SimpleAction({ name, parameter_type: type ? new GLib.VariantType(type) : null });
    a.connect('activate', (_a, param) => {
      try { fn(param ?? undefined); } catch (e) { console.error(`action ${name}: ${e}`); }
    });
    this.app.add_action(a);
  }

  /** Only one summoned thing at a time (the dial's HUD is allowed over anything: it takes no input). */
  private only(keep: { visible: boolean; toggle(): void } | null): void {
    for (const s of [this.dashboard, this.launcher, this.tasksPopup, this.quick, this.keys] as const) {
      if (s !== keep && s.visible) (s as unknown as { close?: () => void; hide?: () => void; toggle(): void }).toggle();
    }
  }

  private startup(): void {
    this.app.hold(); // no window is open most of the time; do not exit
    this.loadCss();
    const summon = (s: { visible: boolean; toggle(): void }) => () => { this.only(s); s.toggle(); };
    this.action('toggle-dashboard', summon(this.dashboard));
    this.action('toggle-launcher', summon(this.launcher));
    this.action('toggle-tasks', summon(this.tasksPopup));
    this.action('toggle-quick', summon(this.quick));
    this.action('toggle-keys', summon(this.keys));
    this.action('toggle-session', () => { this.only(this.launcher); if (this.launcher.visible) this.launcher.close(); else this.launcher.show('p '); });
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
