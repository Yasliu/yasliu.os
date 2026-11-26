# shared by the scripts; source it, do not run it
OS="${YASLIU_OS:-$HOME/.config/yasliu-os}"
TOKENS="$OS/tokens/tokens.json"
[ -f "$TOKENS" ] || TOKENS="$(dirname "$0")/../tokens/tokens.json"

# which compositor is running: sway | hyprland | none
compositor() {
  if [ -n "$SWAYSOCK" ]; then echo sway
  elif [ -n "$HYPRLAND_INSTANCE_SIGNATURE" ]; then echo hyprland
  else echo none; fi
}
