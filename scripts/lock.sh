#!/bin/sh
# Lock the screen (once; a second press does nothing). Colours come from swaylock/config, generated from the tokens.
. "$(dirname "$0")/lib.sh"
pgrep -x swaylock >/dev/null && exit 0
exec swaylock -f -C "$OS/swaylock/config" -i "$OS/assets/wallpaper.png"
