#!/bin/sh
# The dropdown terminal: starts it the first time, shows and hides it after that.
. "$(dirname "$0")/lib.sh"
id=$(jq -r .keys.scratch_app_id "$TOKENS"); term=$(jq -r .keys.terminal "$TOKENS")
case "$(compositor)" in
  sway)
    if swaymsg -t get_tree | jq -e --arg id "$id" '.. | objects | select(.app_id? == $id)' >/dev/null; then
      swaymsg "[app_id=\"$id\"] scratchpad show, resize set width 60 ppt height 40 ppt, move position center"
    else "$term" -a "$id" & fi ;;
  hyprland)
    if hyprctl -j clients | jq -e --arg id "$id" '.[] | select(.class == $id)' >/dev/null; then
      hyprctl dispatch 'hl.dsp.workspace.toggle_special("scratch")'
    else "$term" -a "$id" & fi ;;
esac
