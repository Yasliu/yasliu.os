#!/bin/sh
# Idle policy: dim at 5 minutes, lock at 10, screens off at 12. Works on both compositors.
. "$(dirname "$0")/lib.sh"
case "$(compositor)" in
  sway)     off='swaymsg "output * power off"';                         on='swaymsg "output * power on"' ;;
  hyprland) off="hyprctl dispatch 'hl.dsp.dpms({ action = \"disable\" })'"; on="hyprctl dispatch 'hl.dsp.dpms({ action = \"enable\" })'" ;;
  *) exit 1 ;;
esac
exec swayidle -w \
  timeout 300 'brightnessctl -s set 20%' resume 'brightnessctl -r' \
  timeout 600 "$OS/scripts/lock.sh" \
  timeout 720 "$off" resume "$on" \
  before-sleep "$OS/scripts/lock.sh"
