import Gtk from 'gi://Gtk?version=3.0';
import GLib from 'gi://GLib';
import type { Compositor } from '../compositor/index.js';
import { escapeMarkup } from '../logic/launcher.js';
import { parseBluetooth, parseBrightness, parseDnd, parseProfile, parseRadio, parseWifi, parseWpctl, type Network } from '../logic/quick.js';
import { run, spawn } from '../services/proc.js';
import { focusedMonitor, openOverlay, type Overlay } from './overlay.js';
import { panel, styled, text } from './panel.js';

/**
 * Quick settings: what GNOME's system menu gave you and the new session does not. Wi-Fi, Bluetooth, volume,
 * brightness, power profile, do-not-disturb, lock and log out. It talks to the same tools you would type
 * (nmcli, wpctl, brightnessctl, bluetoothctl, powerprofilesctl, makoctl), so there is no daemon of ours in between.
 */
const SINK = '@DEFAULT_AUDIO_SINK@';

export class QuickSettings {
  private open: Overlay | null = null;
  constructor(private comp: Compositor, private osDir: string) {}

  get visible(): boolean { return !!this.open; }
  toggle(): void { if (this.open) this.close(); else this.show(); }
  close(): void { this.open?.close(); }

  show(): void {
    if (this.open) return;
    let alive = true;
    const body = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12 });
    body.set_size_request(320, -1);

    /** A labelled switch. `set` is called only for the user's own changes, never when we update it from the system. */
    const toggle = (name: string, set: (on: boolean) => void): { row: Gtk.Box; sub: Gtk.Label; sw: Gtk.Switch; update: (on: boolean) => void } => {
      const row = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
      const col = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
      const sub = text('', 'dim', 'small');
      col.pack_start(text(name, 'bold'), false, false, 0);
      col.pack_start(sub, false, false, 0);
      const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER });
      let quiet = false;
      sw.connect('notify::active', () => { if (!quiet) set(sw.active); });
      row.pack_start(col, true, true, 0);
      row.pack_end(sw, false, false, 0);
      return { row, sub, sw, update: (on) => { quiet = true; sw.active = on; quiet = false; } };
    };

    /** A slider that sends its value 150 ms after you stop moving it. */
    const slider = (name: string, send: (v: number) => void, max = 100): { row: Gtk.Box; set: (v: number, sub?: string) => void } => {
      const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 });
      const head = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
      const val = text('', 'dim2', 'small');
      head.pack_start(text(name, 'bold'), true, true, 0);
      head.pack_end(val, false, false, 0);
      const scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, max, 1);
      scale.draw_value = false;
      let quiet = false;
      let timer = 0;
      scale.connect('value-changed', () => {
        val.label = `${Math.round(scale.get_value())}%`;
        if (quiet) return;
        if (timer) GLib.source_remove(timer);
        timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => { timer = 0; send(scale.get_value()); return GLib.SOURCE_REMOVE; });
      });
      row.pack_start(head, false, false, 0);
      row.pack_start(scale, false, false, 0);
      return { row, set: (v, sub) => { quiet = true; scale.set_value(v); quiet = false; val.label = sub ?? `${Math.round(v)}%`; } };
    };

    const wifi = toggle('Wi-Fi', (on) => { run(['nmcli', 'radio', 'wifi', on ? 'on' : 'off']).then(refreshWifi); });
    const nets = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2 });
    const bt = toggle('Bluetooth', (on) => { run(['bluetoothctl', 'power', on ? 'on' : 'off']); });
    const dnd = toggle('Do not disturb', (on) => { run(['makoctl', 'mode', on ? '-a' : '-r', 'do-not-disturb']); });
    const vol = slider('Volume', (v) => { run(['wpctl', 'set-volume', SINK, (v / 100).toFixed(2)]); });
    const mute = styled(new Gtk.Button({ label: 'mute' }), 'flat');
    mute.connect('clicked', () => { run(['wpctl', 'set-mute', SINK, 'toggle']).then(refreshVolume); });
    vol.row.pack_start(mute, false, false, 0);
    const bright = slider('Brightness', (v) => { run(['brightnessctl', 'set', `${Math.max(1, Math.round(v))}%`]); });
    const profiles = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 6, homogeneous: true });
    const profileButtons = new Map<string, Gtk.Button>();
    for (const [id, label] of [['power-saver', 'saver'], ['balanced', 'balanced'], ['performance', 'perf']] as const) {
      const b = new Gtk.Button({ label });
      b.connect('clicked', () => { run(['powerprofilesctl', 'set', id]).then(refreshProfile); });
      profiles.pack_start(b, true, true, 0);
      profileButtons.set(id, b);
    }
    const session = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 6, homogeneous: true });
    const lock = new Gtk.Button({ label: 'lock' });
    const out = new Gtk.Button({ label: 'log out' });
    lock.connect('clicked', () => { this.close(); spawn([`${this.osDir}/scripts/lock.sh`]); });
    let sure = false;
    out.connect('clicked', () => { if (!sure) { sure = true; out.label = 'again to confirm'; return; } this.comp.exit(); });
    session.pack_start(lock, true, true, 0);
    session.pack_start(out, true, true, 0);

    for (const w of [wifi.row, nets, bt.row, dnd.row, vol.row, bright.row, text('power profile', 'bold'), profiles, session]) body.pack_start(w, false, false, 0);

    const refreshWifi = async (): Promise<void> => {
      const on = parseRadio((await run(['nmcli', 'radio', 'wifi'])).out);
      if (!alive) return;
      wifi.update(on);
      nets.get_children().forEach((c) => nets.remove(c));
      if (!on) { wifi.sub.label = 'off'; return; }
      const list: Network[] = parseWifi((await run(['nmcli', '-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list'])).out);
      if (!alive) return;
      wifi.sub.label = list.find((n) => n.inUse)?.ssid ?? 'not connected';
      for (const n of list.filter((x) => !x.inUse).slice(0, 4)) {
        const b = styled(new Gtk.Button({ label: '' }), 'flat');
        const l = b.get_child() as Gtk.Label;
        l.xalign = 0;
        // the padlock is a Nerd Font glyph; JetBrains Mono does not have it
        l.set_markup(`${escapeMarkup(n.ssid)}   ${n.signal}%${n.secure ? '  <span font_family="JetBrainsMono Nerd Font">\uf023</span>' : ''}`);
        b.connect('clicked', () => { wifi.sub.label = `connecting to ${n.ssid}…`; run(['nmcli', 'dev', 'wifi', 'connect', n.ssid]).then((r) => { if (!r.ok) wifi.sub.label = `${n.ssid}: needs a password (use the network applet)`; else refreshWifi(); }); });
        nets.pack_start(b, false, false, 0);
      }
      nets.show_all();
    };
    const refreshVolume = async (): Promise<void> => {
      const v = parseWpctl((await run(['wpctl', 'get-volume', SINK])).out);
      if (alive && v) { vol.set(v.volume * 100, v.muted ? 'muted' : undefined); mute.label = v.muted ? 'unmute' : 'mute'; }
    };
    const refreshProfile = async (): Promise<void> => {
      const p = parseProfile((await run(['powerprofilesctl', 'get'])).out);
      if (!alive) return;
      for (const [id, b] of profileButtons) b.get_style_context()[id === p ? 'add_class' : 'remove_class']('on');
    };
    run(['bluetoothctl', 'show']).then((r) => { if (alive) { bt.update(parseBluetooth(r.out)); bt.sub.label = r.ok ? '' : 'no bluetooth'; } });
    run(['makoctl', 'mode']).then((r) => { if (alive) dnd.update(parseDnd(r.out)); });
    run(['brightnessctl', '-m']).then((r) => { const b = parseBrightness(r.out); if (alive && b !== null) bright.set(b); });
    refreshWifi();
    refreshVolume();
    refreshProfile();

    const monitor = focusedMonitor(this.comp);
    this.open = openOverlay({
      name: 'quick', content: panel('quick.sh', 'esc closes', body), monitor,
      halign: Gtk.Align.END, valign: Gtk.Align.START, margins: { top: 40, right: 8 },
      onClose: () => { alive = false; this.open = null; },
    });
  }
}
