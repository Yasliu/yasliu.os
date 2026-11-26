#!/bin/sh
# One waybar process: the full bar on the primary screen, the slim bar on every other screen.
# If the primary screen is not connected (laptop on its own), the full bar goes on the screen that is.
# Run again after plugging or unplugging a monitor.
. "$(dirname "$0")/lib.sh"
comp=$(compositor)
case "$comp" in
  sway)     outs=$(swaymsg -t get_outputs -r | jq -r '.[] | select(.active) | .name') ;;
  hyprland) outs=$(hyprctl -j monitors | jq -r '.[].name') ;;
  *) echo "bars.sh: no Sway or Hyprland session" >&2; exit 1 ;;
esac
primary=$(jq -r .outputs.primary "$TOKENS")
echo "$outs" | grep -qx "$primary" || primary=$(echo "$outs" | head -n1)
others=$(echo "$outs" | grep -vx "$primary" | jq -R . | jq -s .)
out="${XDG_RUNTIME_DIR:-/tmp}/yasliu-waybar.json"
jq -n --arg p "$primary" --argjson o "$others" \
  --slurpfile full "$OS/waybar/$comp/full.jsonc" --slurpfile slim "$OS/waybar/$comp/slim.jsonc" \
  '[ $full[0] + {output: [$p]} ] + (if ($o | length) > 0 then [ $slim[0] + {output: $o} ] else [] end)' > "$out"
pkill -x waybar 2>/dev/null
exec waybar -c "$out" -s "$OS/waybar/style.css"
