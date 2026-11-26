#!/bin/sh
# First unchecked item of ~/tasks.md is the "now" task (spec Q6 default).
f="$HOME/tasks.md"
[ -f "$f" ] || { echo '{"text": "no tasks.md yet"}'; exit 0; }
task=$(grep -m1 '^[[:space:]]*- \[ \]' "$f" | sed 's/^[[:space:]]*- \[ \] //' | cut -c1-24)
if [ -z "$task" ]; then
  echo '{"text": "all clear"}'
else
  printf '{"text": "> %s"}\n' "$task"
fi
