#!/bin/bash
# Runs Blender with a memory kill-switch: if Blender's memory passes CAP_MB it is killed at once, so a heavy scene can
# never take the 16 GB Mac mini down. Refuses to start when the machine is already short of memory. Memory is the
# footprint Activity Monitor shows (scripts/footprint.py), not RSS: RSS hides what macOS has compressed or swapped,
# and a render once reached a 15 GB footprint while RSS read 1.1 GB. Stopping this script stops Blender too.
#   scripts/blender-guard.sh <cap_mb> <blender args…>
CAP_MB=${1:?usage: blender-guard.sh <cap_mb> <blender args...>}
shift
FREE=$(memory_pressure | awk -F': ' '/free percentage/ {gsub("%","",$2); print $2}')
MIN_FREE=${BLENDER_MIN_FREE:-40}  # lower it for one run when you accept the risk; the CAP_MB kill-switch still applies
if [ "${FREE:-0}" -lt "$MIN_FREE" ]; then
  echo "GUARD: only ${FREE}% memory free, not starting Blender" >&2
  exit 3
fi
"${BLENDER:-blender}" "$@" &
PID=$!
trap 'kill -9 "$PID" 2>/dev/null; exit 143' TERM INT HUP
HERE=$(cd "$(dirname "$0")" && pwd)
PEAK=0
while kill -0 "$PID" 2>/dev/null; do
  MB=$(python3 "$HERE/footprint.py" "$PID" 2>/dev/null)
  if [ -n "$MB" ]; then
    [ "$MB" -gt "$PEAK" ] && PEAK=$MB
    if [ "$MB" -gt "$CAP_MB" ]; then
      kill -9 "$PID"
      echo "GUARD: killed Blender at ${MB} MB (cap ${CAP_MB} MB)" >&2
      exit 137
    fi
  fi
  sleep 0.5
done
wait "$PID"
CODE=$?
echo "GUARD: peak ${PEAK} MB" >&2
exit $CODE
