#!/bin/sh
# The mode chip, driven by Sway's "mode" events (no polling). Prints one waybar JSON line per change.
emit() { jq -nc --arg t "$1" '{text: $t, class: $t}'; }
emit NORMAL
swaymsg -t subscribe -m '["mode"]' | jq --unbuffered -r '.change' | while read -r m; do
  case "$m" in
    default) emit NORMAL ;;
    *) emit "$(printf '%s' "$m" | tr '[:lower:]' '[:upper:]')" ;;
  esac
done
