/** What the shell needs from a compositor. Sway and Hyprland each implement this; nothing else in the app knows which one is running. */
export interface Workspace {
  /** The compositor's own name, e.g. "1:code.ts" on Sway, "code.ts" on Hyprland. Pass this back to focusWorkspace. */
  name: string;
  /** The sheet's number (1 to 5) when the name belongs to one of ours, otherwise -1. */
  n: number;
  output: string;
  focused: boolean;
  visible: boolean;
  urgent: boolean;
  windows: number;
}

export interface OutputRect {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  focused: boolean;
}

export interface ToplevelInfo {
  id: string;
  title: string;
  app: string;
  workspace: string;
}

export type CompositorEvent = 'workspace' | 'window' | 'mode' | 'output';

export interface Compositor {
  readonly kind: 'sway' | 'hyprland' | 'none';
  workspaces(): Workspace[];
  outputs(): OutputRect[];
  windows(): ToplevelInfo[];
  focusWorkspace(name: string): void;
  focusWindow(id: string): void;
  /** Leave the session (back to the login screen, where Zorin/GNOME can be picked). */
  exit(): void;
  /** Subscribe to changes. The callback is not told what changed; ask again. */
  subscribe(cb: (e: CompositorEvent) => void): void;
  close(): void;
}
