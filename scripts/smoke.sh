#!/usr/bin/env bash
set -euo pipefail
kept=$(mktemp)
tar -cf "$kept" firebase.json functions/src/redirects/table.json shared/schema/reservedSlugs.ts
trap 'tar -xf "$kept" && rm "$kept"' EXIT

npm run redirects -- --built
npm --prefix functions run build
npx firebase emulators:exec --config "${ATL_FIREBASE_CONFIG:-firebase.json}" --only functions,hosting \
  --project demo-atl-lighting-design "playwright test -c scripts/deploy/smoke.config.ts"
