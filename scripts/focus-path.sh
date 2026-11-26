#!/bin/sh
# workspace-name > app - title, truncated to ~40 chars (spec 4.2)
json=$(hyprctl -j activewindow 2>/dev/null)
if [ -z "$json" ] || [ "$json" = "Invalid" ]; then
  echo '{"text": ""}'; exit 0
fi
ws=$(echo "$json" | sed -n 's/.*"workspace":{[^}]*"name":"\([^"]*\)".*/\1/p')
cls=$(echo "$json" | sed -n 's/.*"class":"\([^"]*\)".*/\1/p')
title=$(echo "$json" | sed -n 's/.*"title":"\([^"]*\)".*/\1/p')
path="$ws > $cls - $title"
[ ${#path} -gt 40 ] && path="${path:0:39}..."
printf '{"text": "%s"}\n' "$path"
