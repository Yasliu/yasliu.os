// Runs under gjs, against the mock servers started by test/compositor.test.mjs.
import GLib from 'gi://GLib';
import { Hyprland } from '../../shell/src/compositor/hyprland.js';
import { Sway } from '../../shell/src/compositor/sway.js';
import type { Compositor } from '../../shell/src/compositor/types.js';

const which = GLib.getenv('TEST_COMPOSITOR');
const comp: Compositor = which === 'sway' ? new Sway(GLib.getenv('SWAYSOCK')!) : new Hyprland(GLib.getenv('HYPR_DIR')!);
const events: string[] = [];
const out: Record<string, unknown> = {
  workspaces: comp.workspaces(), outputs: comp.outputs(), windows: comp.windows(),
};
comp.focusWorkspace(which === 'sway' ? '3:chat.log' : 'chat.log');
comp.focusWindow(which === 'sway' ? '77' : '0xabc');
const loop = GLib.MainLoop.new(null, false);
comp.subscribe((e) => events.push(e));
GLib.timeout_add(GLib.PRIORITY_DEFAULT, 900, () => { out.events = events; print(JSON.stringify(out)); comp.close(); loop.quit(); return GLib.SOURCE_REMOVE; });
loop.run();
