# yasliu.os

My Zorin OS desktop, rebuilt as the interface of my portfolio ([yasliu.com](https://yasliu.com)):
black, red, mono type, the 刘, sheets as workspaces, panels that earn their pixels.

**Status:** Phase 1 (bar, terminal, notifications, lock, wallpaper) reviewed and fixed against the real
Sway 1.9 and Hyprland 0.57 APIs; tested with fakes, **not yet run on the real machine**. Phase 2 (the shell app) in progress.
See [`docs/DESIGN.md`](docs/DESIGN.md) for the decisions and [`install/PHASE0.md`](install/PHASE0.md) for how to install.

## The one rule: tokens are the source of truth

`tokens/tokens.json` holds every colour, font, monitor and workspace. `node tools/build.mjs` turns it into
**every** config below. Generated files say so in their first line; never edit them by hand.
`node tools/build.mjs --check` fails if one has drifted.

| Generated | From the tokens |
|---|---|
| `sway/config` | outputs, workspaces and their screens, app placement, colours, keys |
| `hypr/hyprland.lua` | the same, for Hyprland >= 0.55 (Lua config) |
| `waybar/{sway,hyprland}/{full,slim}.jsonc`, `waybar/style.css` | the bar |
| `foot/foot.ini`, `mako/config`, `swaylock/config` | terminal, notifications, lock screen |
| `vscode-yasliu-dark/` | the VS Code theme |
| `shell/data/style.css`, `shell/src/tokens.ts` | the shell app's look |

## Layout

| Path | What it is |
|---|---|
| `tokens/` `tools/` | the source of truth and the generator |
| `sway/` `hypr/` | compositor configs (Sway is the daily driver, Hyprland the later track) |
| `waybar/` | the 32 px bar: full on the primary screen, slim on the others |
| `scripts/` | now-task, day progress, mode chip (event driven), bars, lock, idle, scratch terminal, screenshot, wallpaper |
| `shell/` | the one app (TypeScript on GJS + GTK3 + layer-shell): dashboard, command line, tasks, quick settings, the dial |
| `test/` | the Lua API check for the Hyprland config, and the script tests |
| `install.sh` `install/PHASE0.md` | installer (reversible) and the install guide |

## Working on it

```sh
cd shell && npm ci
npm test          # generated files match the tokens + the Hyprland Lua is real API + the scripts behave
npm run build     # generate, typecheck, bundle to shell/dist/shell.js
```

## Principles

1. Windows are the product; shell chrome stays under about 3% of the pixels.
2. Fast on the hot path (<= 120 ms, no warp). Spectacle only when summoned.
3. Red is for "this one" (focus, now). Alarms invert: red block, black text.
4. Real or labelled: no fake data anywhere.
5. The browser is left completely stock. Everything else is themed.
6. Reversible: pick Zorin at the login screen and nothing changed.
