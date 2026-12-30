#!/usr/bin/env bash
set -euo pipefail
project="$1"
bucket="${2:-}"

warn() {
  message="$1 until a project owner runs once, from the repo root:
    scripts/deploy/storage-cors.sh $project ${bucket:-<photo bucket>}"
  echo "::error::$message"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '### Photo bucket CORS\n%s\n' "$message" >>"$GITHUB_STEP_SUMMARY"; fi
  exit 1
}

cors=$(mktemp)
jq --arg p "$project" 'map(.origin |= map(gsub("\\{project\\}"; $p)))' storage.cors.json >"$cors"

if [ -z "$bucket" ] || ! described=$(gcloud storage buckets describe "gs://$bucket" --format=json); then
  warn "The check couldn't read the photo bucket, so the editor may not read photo details"
fi
if [ "$(jq -S '.cors_config // []' <<<"$described")" = "$(jq -S . "$cors")" ]; then exit 0; fi

if ! gcloud storage buckets update "gs://$bucket" --cors-file="$cors" --quiet >/dev/null; then
  warn "The website is live, but the editor cannot read photo details"
fi
echo "gs://$bucket: CORS set for $(jq -r '[.[].origin[]] | join(", ")' "$cors")"
