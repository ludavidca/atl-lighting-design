#!/usr/bin/env bash
# firebase-tools sets a callable's invoker only when it creates the function, not on update.
set -euo pipefail
project="$1"

services=$(gcloud functions list --project "$project" --format=json |
  jq -r '.[] | select(.labels["deployment-callable"] == "true") | .serviceConfig.service // empty')
if [ -z "$services" ]; then
  echo "::error::No callable functions found in $project"
  exit 1
fi

missing=()
for service in $services; do
  region=$(cut -d/ -f4 <<<"$service")
  name=$(cut -d/ -f6 <<<"$service")
  args=(--project "$project" --region "$region")
  if gcloud run services get-iam-policy "$name" "${args[@]}" --format=json |
    jq -e '[.bindings[]? | select(.role == "roles/run.invoker") | .members[]] | index("allUsers")' >/dev/null; then
    continue
  fi
  if gcloud run services add-iam-policy-binding "$name" "${args[@]}" \
    --member=allUsers --role=roles/run.invoker --quiet >/dev/null; then
    echo "$name: browsers can call it again"
  else
    missing+=("gcloud run services add-iam-policy-binding $name ${args[*]} --member=allUsers --role=roles/run.invoker")
  fi
done

if [ "${#missing[@]}" -gt 0 ]; then
  echo "::error::The deploy account cannot let browsers call these functions, so the editor cannot reach them. A project owner must run once:"
  printf '  %s\n' "${missing[@]}"
  exit 1
fi
