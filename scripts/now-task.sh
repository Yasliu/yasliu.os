#!/bin/sh
# The first unchecked item of ~/tasks.md is the "now" task. A task file is plain markdown: "- [ ] write it".
f="${TASKS_FILE:-$HOME/tasks.md}"
if [ ! -f "$f" ]; then
  jq -nc '{text: "no tasks", class: "empty", tooltip: "create ~/tasks.md with lines like:  - [ ] something"}'; exit 0
fi
open='^[[:space:]]*[-*] \[ \]'
task=$(grep -m1 -E "$open" "$f" | sed -E 's/^[[:space:]]*[-*] \[ \] ?//')
n=$(grep -cE "$open" "$f")
if [ -z "$task" ]; then
  jq -nc '{text: "all clear", class: "empty", tooltip: "nothing left to do"}'
else
  jq -nc --arg t "$task" --arg n "$n" '{text: ("▸ " + ($t | .[0:24]) + (if ($t | length) > 24 then "…" else "" end)), class: "now", tooltip: ($t + "\n" + $n + " open")}'
fi
