#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID=atl-lighting-design-v2
PROJECT_NUMBER=836832452032
REPO=ludavidca/atl-lighting-design
REPO_ID=1494196558
OWNER_ID=151972620
POOL=github
PROVIDER=github
PREVIEW_SA=github-preview@$PROJECT_ID.iam.gserviceaccount.com
DEPLOY_SA=github-deploy@$PROJECT_ID.iam.gserviceaccount.com
RUNTIME_SA=functions-runtime@$PROJECT_ID.iam.gserviceaccount.com
JOB=principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.job/$REPO/.github/workflows
MAPPING="google.subject=assertion.sub,attribute.job=assertion.job_workflow_ref + ':' + assertion.event_name"
CONDITION="assertion.repository_id == '$REPO_ID' && assertion.repository_owner_id == '$OWNER_ID'"

DRY_RUN=${DRY_RUN:-0}

say() { printf '\n== %s\n' "$*"; }
run() {
  if [ "$DRY_RUN" = 1 ]; then
    printf '  would run: %s\n' "$*"
  else
    "$@"
  fi
}
exists() { [ "$DRY_RUN" != 1 ] && "$@" >/dev/null 2>&1; }
gc() { run gcloud --project "$PROJECT_ID" --quiet "$@"; }
wait_for() {
  [ "$DRY_RUN" = 1 ] && return
  for _ in $(seq 30); do
    gcloud --project "$PROJECT_ID" iam service-accounts describe "$1" >/dev/null 2>&1 && return
    sleep 10
  done
  printf '%s did not appear after 5 minutes. Run this script again.\n' "$1"
  exit 1
}

if [ "$DRY_RUN" != 1 ]; then
  account=$(gcloud config get account 2>/dev/null)
  printf 'Signed in to Google Cloud as: %s\nProject: %s\n' "$account" "$PROJECT_ID"
  printf 'This must be the Google account that owns the Firebase project, and the project must be on Blaze.\n'
  read -r -p 'Carry on? [y/N] ' answer
  [ "$answer" = y ] || exit 1
fi

say 'Turning on the Google Cloud services the deploy uses'
gc services enable \
  iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  cloudresourcemanager.googleapis.com serviceusage.googleapis.com \
  firebase.googleapis.com firebasehosting.googleapis.com firebaserules.googleapis.com \
  firebaseextensions.googleapis.com compute.googleapis.com cloudfunctions.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com \
  eventarc.googleapis.com pubsub.googleapis.com

say 'Letting GitHub sign in to Google Cloud without a key, for this repository only'
exists gcloud --project "$PROJECT_ID" iam workload-identity-pools describe "$POOL" --location global ||
  gc iam workload-identity-pools create "$POOL" --location global --display-name 'GitHub Actions'
if exists gcloud --project "$PROJECT_ID" iam workload-identity-pools providers describe "$PROVIDER" \
  --location global --workload-identity-pool "$POOL"; then
  gc iam workload-identity-pools providers update-oidc "$PROVIDER" \
    --location global --workload-identity-pool "$POOL" \
    --attribute-mapping "$MAPPING" --attribute-condition "$CONDITION"
else
  gc iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location global --workload-identity-pool "$POOL" --display-name "$REPO" \
    --issuer-uri https://token.actions.githubusercontent.com \
    --attribute-mapping "$MAPPING" --attribute-condition "$CONDITION"
fi

say 'Creating accounts: previews, deploys from main, and the one Cloud Functions run as'
exists gcloud --project "$PROJECT_ID" iam service-accounts describe "$PREVIEW_SA" ||
  gc iam service-accounts create github-preview --display-name 'GitHub pull request previews'
exists gcloud --project "$PROJECT_ID" iam service-accounts describe "$DEPLOY_SA" ||
  gc iam service-accounts create github-deploy --display-name 'GitHub deploys from main'
exists gcloud --project "$PROJECT_ID" iam service-accounts describe "$RUNTIME_SA" ||
  gc iam service-accounts create functions-runtime --display-name 'Cloud Functions runtime'

wait_for "$PREVIEW_SA"
wait_for "$DEPLOY_SA"
wait_for "$RUNTIME_SA"

say 'Giving each account only the roles it needs'
grant() {
  gc projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$1" --role "$2" --condition None --format none
}
for role in roles/firebasehosting.admin roles/serviceusage.apiKeysViewer; do
  grant "$PREVIEW_SA" "$role"
done
for role in roles/firebasehosting.admin roles/serviceusage.apiKeysViewer \
  roles/serviceusage.serviceUsageConsumer roles/run.viewer roles/cloudfunctions.admin \
  roles/firebaserules.admin roles/firebaseextensions.viewer; do
  grant "$DEPLOY_SA" "$role"
done
gc iam service-accounts add-iam-policy-binding "$RUNTIME_SA" \
  --member "serviceAccount:$DEPLOY_SA" --role roles/iam.serviceAccountUser --format none

say "Letting only main's Preview workflow use the preview account and only main's Deploy workflow use the deploy account"
gc iam service-accounts add-iam-policy-binding "$PREVIEW_SA" \
  --member "$JOB/preview.yml@refs/heads/main:workflow_run" --role roles/iam.workloadIdentityUser --format none
gc iam service-accounts add-iam-policy-binding "$DEPLOY_SA" \
  --member "$JOB/deploy.yml@refs/heads/main:push" --role roles/iam.workloadIdentityUser --format none

say 'Keeping the last 10 releases of the live site'
if [ "$DRY_RUN" = 1 ]; then
  printf '  would set maxVersions to 10 on sites/%s/config\n' "$PROJECT_ID"
elif ! curl -fsS -X PATCH \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "x-goog-user-project: $PROJECT_ID" \
  -H 'Content-Type: application/json' \
  -d '{"maxVersions": 10}' \
  "https://firebasehosting.googleapis.com/v1beta1/sites/$PROJECT_ID/config?updateMask=maxVersions" >/dev/null; then
  printf '  Could not set it here. In the Firebase console: Hosting > Release history > three dots > Release storage settings > 10.\n'
fi

say 'Done. Open a pull request: the Preview workflow should comment a preview link.'
