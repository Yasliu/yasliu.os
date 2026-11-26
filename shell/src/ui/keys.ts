import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import { binds } from '../binds.js';
import { focusedMonitor, openOverlay, type Overlay } from './overlay.js';
import { panel, styled, text } from './panel.js';

/** Super+/ : every binding, grouped. A learning aid while the keys are new; the list is checked against the real config. */
const GROUPS: [string, string][] = [['summon', 'summon'], ['workspaces', 'workspaces'], ['windows', 'windows'], ['system', 'system']];

export class KeysSheet {
  private open: Overlay | null = null;
  constructor(private comp: Compositor) {}
  get visible(): boolean { return !!this.open; }
  toggle(): void { if (this.open) this.open.close(); else this.show(); }

  show(): void {
    if (this.open) return;
    const grid = new Gtk.Grid({ column_spacing: 40, row_spacing: 2 });
    let row = 0;
    for (const [id, title] of GROUPS) {
      grid.attach(styled(text(title.toUpperCase(), 'group-title'), 'group-title'), 0, row++, 2, 1);
      for (const b of binds.filter((x) => x.group === id)) {
        const caps = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
        for (const k of b.keys.split(/\+|\s{2,}/).filter(Boolean)) caps.pack_start(styled(text(k, 'keycap'), 'keycap'), false, false, 0);
        grid.attach(caps, 0, row, 1, 1);
        grid.attach(text(b.what, 'dim2'), 1, row++, 1, 1);
      }
    }
    const body = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
    body.pack_start(grid, false, false, 0);
    body.set_size_request(780, -1);
    this.open = openOverlay({ name: 'keys', content: panel('keys.md', 'Super is the Windows key', body, { hot: true }), dim: true, monitor: focusedMonitor(this.comp), onClose: () => { this.open = null; } });
  }
}
