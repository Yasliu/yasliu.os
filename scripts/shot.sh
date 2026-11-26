#!/bin/sh
# Region screenshot: saved to ~/Pictures/Screenshots and copied to the clipboard.
dir="$HOME/Pictures/Screenshots"; mkdir -p "$dir"
f="$dir/$(date +%F_%H-%M-%S).png"
region=$(slurp) || exit 0
grim -g "$region" "$f" && wl-copy < "$f" && notify-send -a screenshot "Screenshot copied" "$f"
