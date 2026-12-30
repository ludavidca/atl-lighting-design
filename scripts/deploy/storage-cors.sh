#!/usr/bin/env bash
set -euo pipefail
project="$1"
bucket="$2"
cors=$(mktemp)
jq --arg p "$project" 'map(.origin |= map(gsub("\\{project\\}"; $p)))' storage.cors.json >"$cors"

live=$(gcloud storage buckets describe "gs://$bucket" --format=json | jq -S '.cors_config // []')
if [ "$live" = "$(jq -S . "$cors")" ]; then exit 0; fi

if ! gcloud storage buckets update "gs://$bucket" --cors-file="$cors" --quiet >/dev/null; then
  message="The website is live, but the editor cannot read photo details until a project owner runs once, from the repo root:
    scripts/deploy/storage-cors.sh $project $bucket"
  echo "::error::$message"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '### Photo bucket CORS\n%s\n' "$message" >>"$GITHUB_STEP_SUMMARY"; fi
  exit 1
fi
echo "gs://$bucket: CORS set for $(jq -r '[.[].origin[]] | join(", ")' "$cors")"
