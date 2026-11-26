#!/bin/sh
# yasliu.os installer. Touches ONLY the new session's paths; GNOME is never read or written.
set -e
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
CFG="$HOME/.config/yasliu-os"

mkdir -p "$CFG"
cp -r "$REPO_DIR"/tokens "$REPO_DIR"/hypr "$REPO_DIR"/waybar "$REPO_DIR"/foot "$REPO_DIR"/mako "$REPO_DIR"/kanshi "$REPO_DIR"/scripts "$REPO_DIR"/assets "$CFG"/
chmod +x "$CFG"/scripts/*.sh

# render the wallpaper locally (no binary sits in the repo)
if [ ! -f "$CFG/assets/wallpaper.png" ]; then
  python3 "$CFG/scripts/make-wallpaper.py"
fi

# link the Hyprland + kanshi entry configs (only the new session reads these)
mkdir -p "$HOME/.config/hypr" "$HOME/.config/kanshi" "$HOME/.config/foot"
ln -sf "$CFG/hypr/hyprland.conf" "$HOME/.config/hypr/hyprland.conf"
ln -sf "$CFG/kanshi/kanshi.conf" "$HOME/.config/kanshi/kanshi.conf"
ln -sf "$CFG/foot/foot.ini" "$HOME/.config/foot/foot.ini"

echo ""
echo "installed to $CFG"
echo "next: see install/PHASE0.md - get Hyprland itself onto Zorin, then pick Hyprland at the login screen"
