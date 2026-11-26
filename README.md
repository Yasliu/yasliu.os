# yasliu.os

My Zorin OS desktop, rebuilt as the interface of my portfolio
([yasliu.com](https://yasliu.com) / [repo](https://github.com/Yasliu/yasliu---portfolio-redesign)):
black, red, mono type, sheets as workspaces, panels that earn their pixels.

**Status: Phase 1 configs drafted, not yet installed on the machine.**
The full design spec lives in [`docs/design-spec.md`](docs/design-spec.md);
it was written for this project by the chat that built the portfolio.

## What's here

| Path | What it is |
|---|---|
| `tokens/` | The single source of truth: palette, ANSI 16, type scale, layout numbers |
| `hypr/` | Hyprland config: master layout, 6 px gaps, hairline borders, named workspaces (`code.ts`, `web.html`, `chat.log`, `make.png`, `tmp`), keybinds, idle/lock |
| `waybar/` | The 32 px bar (full variant for the primary screen, slim for the other two) + the mode chip (`NORMAL`/`RESIZE`/`COMMAND`) |
| `scripts/` | Now-task, day progress (07:00-23:00), focus path, mode chip, wallpaper renderer |
| `foot/`, `mako/`, `kanshi/` | Terminal theme, notifications, monitor roles + scales |
| `vscode-yasliu-dark/` | The portfolio's syntax colours as a VS Code theme |
| `install/PHASE0.md` | The honest part: getting Hyprland onto Ubuntu 24.04, screen-share tests, recovery |

## Principles (from the spec)

1. Windows are the product; shell chrome stays under ~3% of the pixels.
2. Fast on the hot path: <= 120 ms, no overshoot.
3. Red is for "this one" (focus, now); alarms invert (red block, black text).
4. Every glyph earns its place; no fake data anywhere.
5. Fully reversible: pick Zorin at the login screen and nothing changed.

## Roadmap

- [x] Phase 0 guide (Hyprland install + tests)
- [x] Phase 1 configs: bar, terminals, notifications, lock, wallpaper
- [ ] Phase 1 on hardware: screen-share test, 3 working days, battery check
- [ ] Phase 2: the AGS app (day line, command line, tasks, dashboard, quick settings)
- [ ] Phase 2: the dial, a desktop-native version of the portfolio's rolling wheel
- [ ] Phase 3: gtklock screen, calm mode
