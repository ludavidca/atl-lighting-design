#!/usr/bin/env bash
# firebase-tools sets a callable's invoker only when it creates the function, not on update.
set -euo pipefail
project="$1"
source_dir="${FUNCTIONS_SRC:-functions/src}"

ours=$(grep -rhoE 'export const \w+ = (editorCall|onCall)\(' "$source_dir" | cut -d' ' -f3 | tr '[:upper:]' '[:lower:]')

warn() {
  echo "::error::$1"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '### Editor functions\n%s\n' "$1" >>"$GITHUB_STEP_SUMMARY"; fi
}

if ! deployed=$(gcloud functions list --project "$project" --format=json); then
  warn "The check couldn't run: the deployed functions could not be listed in $project."
  exit 1
fi
services=$(jq -r --arg ours "$ours" '($ours | split("\n")) as $names | .[]
    | select(.labels["deployment-callable"] == "true")
    | select((.name | split("/") | last | ascii_downcase) as $n | $names | index($n))
    | .serviceConfig.service // empty' <<<"$deployed")

if [ -z "$services" ]; then
  warn "None of this repository's callable functions were found in $project."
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
  warn "The website is live, but the editor cannot reach these functions until a project owner runs once:
$(printf '    %s\n' "${missing[@]}")"
  exit 1
fi
