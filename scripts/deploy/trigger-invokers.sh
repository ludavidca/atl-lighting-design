#!/usr/bin/env bash
# Eventarc delivers events as the trigger's service account, which needs run.invoker; firebase-tools does not always grant it.
set -euo pipefail
project="$1"

warn() {
  echo "::error::$1"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '### Event triggers\n%s\n' "$1" >>"$GITHUB_STEP_SUMMARY"; fi
}

if ! deployed=$(gcloud functions list --project "$project" --format=json); then
  warn "The check couldn't run: the deployed functions could not be listed in $project."
  exit 1
fi
triggers=$(jq -r '.[] | select(.eventTrigger.serviceAccountEmail and .serviceConfig.service)
    | "\(.serviceConfig.service) \(.eventTrigger.serviceAccountEmail)"' <<<"$deployed")

missing=()
while read -r service account; do
  [ -n "$service" ] || continue
  region=$(cut -d/ -f4 <<<"$service")
  name=$(cut -d/ -f6 <<<"$service")
  args=(--project "$project" --region "$region")
  member="serviceAccount:$account"
  if gcloud run services get-iam-policy "$name" "${args[@]}" --format=json |
    jq -e --arg m "$member" '[.bindings[]? | select(.role == "roles/run.invoker") | .members[]] | index($m)' >/dev/null; then
    continue
  fi
  if gcloud run services add-iam-policy-binding "$name" "${args[@]}" \
    --member="$member" --role=roles/run.invoker --quiet >/dev/null; then
    echo "$name: events reach it again"
  else
    missing+=("gcloud run services add-iam-policy-binding $name ${args[*]} --member=$member --role=roles/run.invoker")
  fi
done <<<"$triggers"

if [ "${#missing[@]}" -gt 0 ]; then
  warn "The website is live, but uploaded photos are not resized until a project owner runs once:
$(printf '    %s\n' "${missing[@]}")"
  exit 1
fi
