# Phase 0: getting a compositor onto Zorin

Zorin OS 18.1 is Ubuntu 24.04 underneath. **Sway is in apt and is the route to take today.**
Hyprland is a second track (section 4) and cannot be installed the casual way. Nothing here touches GNOME:
at the login screen you pick *Sway* or *Zorin*, and Zorin is exactly as you left it.

## 1. Why Sway first (checked, not assumed)

Hyprland's own build files list the minimum library versions it needs. Ubuntu 24.04 ships older ones:

| Library | Hyprland 0.54 needs | Hyprland 0.57 needs | Ubuntu 24.04 has |
|---|---|---|---|
| libwayland (server) | >= 1.22.91 | >= 1.22.91 | 1.22.0 |
| wayland-protocols | >= 1.45 | >= 1.49 | 1.45 |
| libinput | >= 1.28 | >= 1.29 | 1.25 |
| xkbcommon | >= 1.11 | >= 1.11 | 1.6 |
| Lua | n/a (`.conf` config) | **5.5** | 5.4 |
| aquamarine / hyprutils / hyprlang / hyprgraphics / hyprcursor | needed | needed | not packaged |

libwayland and libinput are core GNOME libraries, so replacing them system-wide could break the fallback session.
Any Hyprland route therefore needs an isolated prefix (Nix, or a private `--prefix` build). Sway 1.9 needs none of that.

## 2. Install (all apt, all reversible)

```sh
sudo apt install sway swaybg swayidle swaylock waybar mako-notifier foot \
  grim slurp wl-clipboard cliphist brightnessctl playerctl jq socat libnotify-bin \
  xdg-desktop-portal-wlr xdg-desktop-portal-gtk policykit-1-gnome network-manager-gnome blueman \
  gjs gir1.2-gtk-3.0 gir1.2-gtklayershell-0.1 libgtk-layer-shell0 gir1.2-nm-1.0 gir1.2-upowerglib-1.0 \
  python3-pil fonts-noto-cjk curl git
```

Every package above was checked against the 24.04 index on your machine. `node` and `npm` you already have.

## 3. Apply this repo

```sh
git clone https://github.com/Yasliu/yasliu.os.git && cd yasliu.os
./install.sh                  # builds the shell app, copies to ~/.config/yasliu-os, links the configs
```

Log out, choose **Sway** (the gear icon on the login screen), log in.
To undo: `./install.sh --uninstall` restores any file it backed up.

## 4. Before you rely on it: the screen-share test (spec risk R2)

Your Meet, Slack, Discord and OBS are flatpaks. Under Wayland they need the portal that matches the compositor.
For Sway that is `xdg-desktop-portal-wlr` (installed above). Test, in this order, **before** a workday:

1. Join a Meet call and share a window, then a screen.
2. Share your screen from Slack.
3. Share from Discord.
4. Record one minute in OBS with a window source.

If any of these fail, use the Zorin session for meetings; the two sessions coexist.

## 5. Hyprland (later, optional)

`hypr/hyprland.lua` is generated and kept current against the Hyprland 0.57 API (`node test/hypr-lua.test.mjs`
checks every call against the wiki), but **it has never run on a real Hyprland**. When you want it:

- **Nix (recommended).** Install Nix, run Hyprland from nixpkgs. It brings its own wayland, libinput, xkbcommon and Lua, and cannot damage the system.
- **Private prefix.** Build wayland, wayland-protocols, libinput, xkbcommon, Lua 5.5, then hyprutils, hyprlang, aquamarine, hyprgraphics, hyprcursor, then Hyprland, all into `~/.local/yasliu-prefix`, and start it with `PKG_CONFIG_PATH` and `LD_LIBRARY_PATH` pointing there. An evening or two, and it needs gcc-14.

The shell app and the bar already speak both compositors.

## 6. Recovery

- Login screen: pick **Zorin**. Nothing changed.
- Black screen after login: `Ctrl+Alt+F3` for a TTY, then `./install.sh --uninstall`.
- GDM stays stock (accepted: theming it would touch GNOME).

## 7. What the installer does and does not touch

Touches: `~/.config/yasliu-os/`, links in `~/.config/{sway,hypr,foot,swaylock}/`, `~/.local/share/fonts/Doto.ttf`, and
`~/.vscode/extensions/yasliu.yasliu-dark-0.1.0` (a link).
A file already at a link location is moved to `<name>.yasliu-backup`.
Never touches: dconf, gsettings, `~/.config/gtk-3.0`, `~/.config/gtk-4.0`, anything of GNOME's. The browser is left completely stock.
