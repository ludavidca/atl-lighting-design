#!/usr/bin/env bash
set -u
log="$RUNNER_TEMP/firebase-debug.log"
for attempt in 1 2; do
  rm -f "$log" "$log.kept"
  touch "$log"
  # firebase-tools deletes its debug log on exit code 1; the hard link keeps it.
  ln "$log" "$log.kept"
  FIREBASE_DEBUG_PATH="$log" npx firebase deploy --only "$1" --non-interactive --force && exit 0
  grep -E '<<< \[apiv2\]\[status\] ' "$log.kept" | grep -vE ' [23][0-9]{2}$' || true
  [ "$attempt" = 1 ] && sleep 30
done
exit 1
