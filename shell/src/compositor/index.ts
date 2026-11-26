import GLib from 'gi://GLib';
import { Hyprland } from './hyprland.js';
import { Sway } from './sway.js';
import type { Compositor } from './types.js';

export * from './types.js';

/** A stand-in for when the app runs under something else (GNOME, for previewing): nothing to ask, nothing to tell. */
class None implements Compositor {
  readonly kind = 'none' as const;
  workspaces() { return []; }
  outputs() { return []; }
  windows() { return []; }
  focusWorkspace(): void {}
  focusWindow(): void {}
  exit(): void {}
  subscribe(): void {}
  close(): void {}
}

export function connect(): Compositor {
  try {
    if (GLib.getenv('SWAYSOCK')) return new Sway();
    if (GLib.getenv('HYPRLAND_INSTANCE_SIGNATURE')) return new Hyprland();
  } catch (e) {
    console.error(`compositor: ${e}`);
  }
  return new None();
}
