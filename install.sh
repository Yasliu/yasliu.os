#!/bin/sh
# yasliu.os installer.
#
#   ./install.sh               build, copy to ~/.config/yasliu-os, link the entry configs
#   ./install.sh --no-shell    skip building the shell app (bar and configs only)
#   ./install.sh --uninstall   remove the links and restore any file this installer backed up
#
# It touches ONLY the new session's own paths. GNOME's settings (dconf, gsettings, ~/.config/gtk-*) are never read or written.
# A file that already exists where a link goes is moved to <name>.yasliu-backup, not overwritten.
set -eu

REPO="$(cd "$(dirname "$0")" && pwd)"
CFG="$HOME/.config/yasliu-os"
LINKS="sway/config:$HOME/.config/sway/config
hypr/hyprland.lua:$HOME/.config/hypr/hyprland.lua
foot/foot.ini:$HOME/.config/foot/foot.ini
swaylock/config:$HOME/.config/swaylock/config"

link() { # link SRC DEST
  mkdir -p "$(dirname "$2")"
  if [ -e "$2" ] && [ ! -L "$2" ]; then mv "$2" "$2.yasliu-backup"; echo "  backed up $2 -> $2.yasliu-backup"; fi
  ln -sfn "$1" "$2"
}

if [ "${1:-}" = "--uninstall" ]; then
  echo "$LINKS" | while IFS=: read -r rel dest; do
    if [ -L "$dest" ]; then rm "$dest"; echo "  removed $dest"; fi
    if [ -e "$dest.yasliu-backup" ]; then mv "$dest.yasliu-backup" "$dest"; echo "  restored $dest"; fi
  done
  rm -f "$HOME/.vscode/extensions/yasliu.yasliu-dark-0.1.0"
  echo "links removed. $CFG and any installed fonts are left in place (delete $CFG by hand if you want it gone)."
  exit 0
fi

# ── what is missing? ──
missing=""
for c in jq socat gjs node npm python3 waybar mako foot swaylock swayidle grim slurp wl-copy cliphist brightnessctl playerctl notify-send gapplication; do
  command -v "$c" >/dev/null 2>&1 || missing="$missing $c"
done
command -v sway >/dev/null 2>&1 || command -v Hyprland >/dev/null 2>&1 || missing="$missing sway(or Hyprland)"
python3 -c 'import PIL' 2>/dev/null || missing="$missing python3-pil"
if [ -n "$missing" ]; then
  echo "missing:$missing"
  echo "see install/PHASE0.md for the apt line that installs all of it."
  exit 1
fi

echo "yasliu.os -> $CFG"
if [ "${1:-}" != "--no-shell" ]; then
  echo "building the shell app"
  (cd "$REPO/shell" && npm ci --no-audit --no-fund && npm run build)
fi
node "$REPO/tools/build.mjs" >/dev/null

rm -rf "$CFG"; mkdir -p "$CFG"
for d in tokens scripts waybar sway hypr foot mako swaylock bin; do cp -a "$REPO/$d" "$CFG/$d"; done
mkdir -p "$CFG/assets" "$CFG/shell"
[ -d "$REPO/shell/dist" ] && cp -a "$REPO/shell/dist" "$REPO/shell/data" "$CFG/shell/"
chmod +x "$CFG"/scripts/*.sh "$CFG"/bin/*
python3 "$CFG/scripts/make-wallpaper.py" 1920 1080 "$CFG/assets/wallpaper.png"

echo "$LINKS" | while IFS=: read -r rel dest; do link "$CFG/$rel" "$dest"; done

# Doto (display numerals) is not in apt; it is OFL-licensed, fetched once from Google Fonts.
if ! fc-list | grep -qi 'doto'; then
  mkdir -p "$HOME/.local/share/fonts"
  if curl -fsSL -o "$HOME/.local/share/fonts/Doto.ttf" 'https://raw.githubusercontent.com/google/fonts/main/ofl/doto/Doto%5BROND%2Cwght%5D.ttf'; then
    fc-cache -f >/dev/null 2>&1 && echo "  installed the Doto font"
  else echo "  could not fetch Doto; big numerals will fall back to JetBrains Mono"; fi
fi

# VS Code: a theme is a folder in ~/.vscode/extensions; this one is a link to the repo copy.
if [ -d "$HOME/.vscode/extensions" ]; then
  ln -sfn "$REPO/vscode-yasliu-dark" "$HOME/.vscode/extensions/yasliu.yasliu-dark-0.1.0"
  echo "  VS Code: restart it, then pick 'yasliu dark' in Preferences > Color Theme"
fi

echo
echo "installed. Log out and choose 'Sway' at the login screen (GNOME is untouched: choose Zorin to go back)."
