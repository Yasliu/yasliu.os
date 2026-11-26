#!/bin/sh
# The mode chip, driven by Hyprland's socket2 "submap" events (no polling).
emit() { jq -nc --arg t "$1" '{text: $t, class: $t}'; }
emit NORMAL
sock="${XDG_RUNTIME_DIR}/hypr/${HYPRLAND_INSTANCE_SIGNATURE}/.socket2.sock"
socat -u "UNIX-CONNECT:$sock" - | while IFS= read -r line; do
  case "$line" in
    submap'>>'*)
      m=${line#submap>>}
      if [ -z "$m" ]; then emit NORMAL; else emit "$(printf '%s' "$m" | tr '[:lower:]' '[:upper:]')"; fi ;;
  esac
done
