#!/bin/sh
# Reads the active Hyprland submap and prints the mode chip as waybar JSON.
submap=$(hyprctl submap -j 2>/dev/null | tr -d '\n' | sed 's/.*"submap":"\([A-Za-z]*\)".*/\1/')
[ -z "$submap" ] && submap="NORMAL"
case "$submap" in
  resize)  label="RESIZE" ;;
  command) label="COMMAND" ;;
  pass)    label="PASS" ;;
  *)       label="NORMAL" ;;
esac
printf '{"text": " %s ", "class": "%s"}\n' "$label" "$label"
