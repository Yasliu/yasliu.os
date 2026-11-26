#!/bin/sh
# How far through the waking day it is, in blocks. Bounds come from tokens/tokens.json (day.start, day.end).
# After the end of the day the class turns "late" (amber): a nudge to sleep.
. "$(dirname "$0")/lib.sh"
start=$(jq -r .day.start "$TOKENS"); end=$(jq -r .day.end "$TOKENS")
s=$(date -d "today $start" +%s); e=$(date -d "today $end" +%s); now=$(date +%s)
cls=""; [ "$now" -ge "$e" ] && cls="late"
[ "$now" -lt "$s" ] && now=$s
[ "$now" -gt "$e" ] && now=$e
pct=$(( (now - s) * 100 / (e - s) ))
filled=$(( (pct * 7 + 50) / 100 ))
bar=""; i=0
while [ "$i" -lt 7 ]; do
  if [ "$i" -lt "$filled" ]; then bar="${bar}▰"; else bar="${bar}▱"; fi
  i=$((i + 1))
done
left=$(( (e - now) / 60 ))
tip="${pct}% of the day · $((left / 60))h$(printf '%02d' $((left % 60)))m left"
[ "$cls" = late ] && tip="past ${end}: time to wind down"
jq -nc --arg t "day $bar $pct%" --arg c "$cls" --arg tip "$tip" '{text: $t, class: $c, tooltip: $tip}'
