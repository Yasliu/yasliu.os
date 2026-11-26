#!/bin/sh
# Day progress 07:00-23:00 (spec Q10 default) in block characters.
start=$(date -d "07:00" +%s); end=$(date -d "23:00" +%s); now=$(date +%s)
[ "$now" -lt "$start" ] && now=$start
[ "$now" -gt "$end" ] && now=$end
pct=$(( (now - start) * 100 / (end - start) ))
filled=$(( pct / 15 )); [ "$filled" -gt 7 ] && filled=7
bar=""
i=0
while [ $i -lt 7 ]; do
  if [ $i -lt $filled ]; then bar="$bar\u25b0"; else bar="$bar\u25b1"; fi
  i=$((i+1))
done
printf '{"text": "day %b %d%%"}\n' "$bar" "$pct"
