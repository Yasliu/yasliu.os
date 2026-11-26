# Phase 0: get the compositor onto Zorin (the honest part)

Zorin OS 18.1 sits on Ubuntu 24.04, and **Hyprland is not in those repos**
(verified on your machine: no apt candidate). Nothing below touches GNOME.
GNOME stays your fallback at the login screen, plus a TTY (`Ctrl+Alt+F3`).

## 1. Install the apt side first (all packaged, no risk)

```sh
sudo apt install waybar mako-notifier wofi rofi swaybg swaylock swayidle \\
  kanshi wlogout cliphist grim slurp brightnessctl playerctl wl-clipboard \\
  foot kitty alacritty fonts-noto-cjk meson ninja-build valac gcc-14 jq \\
  network-manager-gnome blueman curl git build-essential cmake
```

## 2. Hyprland itself. Three routes, in order of preference

**Route A, source build (the wiki path).** Install gcc-14, then build
Hyprland's helper libraries (aquamarine, hyprutils, hyprlang, hyprcursor,
hyprgraphics, hyprwayland-scanner) and Hyprland itself from the official
repos: <https://wiki.hyprland.org/Getting-Started/Installation/>. On 24.04
several of those helper libraries are also not in apt, which is why the
build takes a while. `cmake --install` puts a `Hyprland.desktop` session
file in place, which is what makes it appear at the login screen.

**Route B, a third-party package source.** Some community repos package
Hyprland for 24.04. Only use one you can verify (check the maintainer and
the issues page before trusting it). Unverified by me; your call.

**Route C, Nix (isolated, leaves Ubuntu alone).** Install Nix and run
Hyprland from nixpkgs. Heavier conceptually, but it cannot damage the
system and makes rollbacks trivial.

**The hedge: Sway.** `apt install sway` works on 24.04 and every config in
this repo runs on it unchanged except three IPC calls (workspaces, submap,
cursor position). If Hyprland fights you for more than an evening, run Sway
for a week and revisit.

## 3. Before daily use: the screen-share test (spec risk R2)

Your Meet/Slack/Discord/OBS are flatpaks. Under Wayland they need a working
portal; the Hyprland one (`xdg-desktop-portal-hyprland`) is also a source
build. Test, in this order, before you commit a workday:

1. Join a Meet call and share a window, then a screen.
2. Share your screen from Slack.
3. Share from Discord.
4. Record one minute in OBS with a window source.

If any fails, keep GNOME for meetings; the sessions coexist.

## 4. Recovery plan

- Login screen: pick **Zorin** instead of Hyprland. Nothing changed.
- Black screen or crash: `Ctrl+Alt+F3` gives a TTY; `sudo apt remove hyprland`
  or just log in as GNOME and delete `~/.config/hypr/hyprland.conf`.
- GDM stays stock (accepted, spec Q21).

## 5. Apply this repo

```sh
git clone https://github.com/Yasliu/yasliu.os.git
cd yasliu.os
./install.sh
```

Then log out, pick **Hyprland** (or **Sway**, the config works for both),
and run the Phase 0 checklist above.
