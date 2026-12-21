#!/bin/bash
# Sets up the job that carries unused Google Maps loads forward.
#
# Run it in Google Cloud Shell, signed in as the owner of both projects:
#   bash setup-rolling-limit.sh
#
# It asks before each part that changes something, and it's safe to run again.
# This file is made by build-setup.mjs, which puts index.js and package.json in it.
set -euo pipefail

MAPS_PROJECT=pinpoint-roam          # has the Maps key, the limit and billing
GAME_PROJECT=pinpoint-roam-8c75f    # has the game's database, on the free plan
GAME_DATABASE=https://pinpoint-roam-8c75f-default-rtdb.firebaseio.com
REGION=us-central1
NAME=rolling-limit
RUNNER="$NAME@$MAPS_PROJECT.iam.gserviceaccount.com"
BUILDER="$NAME-build@$MAPS_PROJECT.iam.gserviceaccount.com"

ask() {
  echo
  read -r -p "$1 Type yes to go on: " answer
  [ "$answer" = yes ] || { echo "Stopped. Nothing more was changed."; exit 1; }
}
# New accounts take a moment to be known everywhere in Google Cloud.
retry() {
  for _ in 1 2 3 4 5 6; do "$@" && return 0; echo "Trying again in 10 seconds..."; sleep 10; done
  echo "That kept failing. Stopped."; return 1
}
account() {
  gcloud iam service-accounts describe "$1@$MAPS_PROJECT.iam.gserviceaccount.com" --project="$MAPS_PROJECT" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$1" --project="$MAPS_PROJECT" --display-name="$2"
}
grant() { # project, account, role
  retry gcloud projects add-iam-policy-binding "$1" --member="serviceAccount:$2" --role="$3" --condition=None --format=none
}

echo "Step 1 of 4: the job's accounts"
echo "  - turns on the Google services the job needs in $MAPS_PROJECT"
echo "  - makes an account that may change quotas and read usage in $MAPS_PROJECT,"
echo "    and write to the database in $GAME_PROJECT"
echo "  - makes a second account that is only used to build the job"
ask "Do step 1?"
gcloud services enable --project="$MAPS_PROJECT" \
  cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  cloudscheduler.googleapis.com monitoring.googleapis.com logging.googleapis.com serviceusage.googleapis.com iam.googleapis.com
account "$NAME" "Sets the daily Maps limit"
account "$NAME-build" "Builds the daily Maps limit job"
grant "$MAPS_PROJECT" "$RUNNER" roles/servicemanagement.quotaAdmin
grant "$MAPS_PROJECT" "$RUNNER" roles/monitoring.viewer
grant "$GAME_PROJECT" "$RUNNER" roles/firebasedatabase.admin
grant "$MAPS_PROJECT" "$BUILDER" roles/run.builder

echo
echo "Step 2 of 4: install the job, and try it without changing the limit"
ask "Do step 2? It takes a few minutes."
CODE=$(mktemp -d)
cat > "$CODE/index.js" <<'END_OF_INDEX_JS'
@@index.js@@
END_OF_INDEX_JS
cat > "$CODE/package.json" <<'END_OF_PACKAGE_JSON'
@@package.json@@
END_OF_PACKAGE_JSON
retry gcloud functions deploy "$NAME" --project="$MAPS_PROJECT" --region="$REGION" --gen2 --quiet \
  --runtime=nodejs24 --source="$CODE" --entry-point=rollingLimit --trigger-http --no-allow-unauthenticated \
  --service-account="$RUNNER" --build-service-account="projects/$MAPS_PROJECT/serviceAccounts/$BUILDER" \
  --set-env-vars="MAPS_PROJECT=$MAPS_PROJECT,GAME_DATABASE=$GAME_DATABASE" \
  --memory=256Mi --timeout=120s --max-instances=1
call() {
  local answer
  answer=$(gcloud functions call "$NAME" --project="$MAPS_PROJECT" --region="$REGION" --gen2 --data="$1")
  echo "$answer"
  [[ "$answer" == *'"limit"'* ]]
}
echo "Trial run. \"was\" is the limit now, and \"limit\" is what the job would set:"
retry call '{"dry":true}'

echo
echo "Step 3 of 4: set Google's limit for the first time, then every hour by itself"
ask "Do the numbers above look right? Do step 3?"
retry call '{}'
URL=$(gcloud functions describe "$NAME" --project="$MAPS_PROJECT" --region="$REGION" --gen2 --format='value(serviceConfig.uri)')
retry gcloud run services add-iam-policy-binding "$NAME" --project="$MAPS_PROJECT" --region="$REGION" \
  --member="serviceAccount:$RUNNER" --role=roles/run.invoker --format=none
VERB=create
gcloud scheduler jobs describe "$NAME" --project="$MAPS_PROJECT" --location="$REGION" >/dev/null 2>&1 && VERB=update
gcloud scheduler jobs "$VERB" http "$NAME" --project="$MAPS_PROJECT" --location="$REGION" \
  --schedule="5 * * * *" --time-zone=America/Los_Angeles --uri="$URL" --http-method=POST \
  --oidc-service-account-email="$RUNNER" --oidc-token-audience="$URL" --attempt-deadline=180s

echo
echo "Step 4 of 4: an email when the job fails"
EMAIL=$(gcloud config get-value account 2>/dev/null)
if [ -n "$(gcloud alpha monitoring policies list --project="$MAPS_PROJECT" --filter="displayName='$NAME failed'" --format='value(name)')" ]; then
  echo "Already set up."
else
  ask "Send failure emails to $EMAIL?"
  cat > "$CODE/channel.json" <<END_OF_CHANNEL
{ "type": "email", "displayName": "$NAME", "labels": { "email_address": "$EMAIL" } }
END_OF_CHANNEL
  CHANNEL=$(gcloud beta monitoring channels create --project="$MAPS_PROJECT" --channel-content-from-file="$CODE/channel.json" --format='value(name)')
  cat > "$CODE/policy.json" <<END_OF_POLICY
{
  "displayName": "$NAME failed",
  "documentation": { "content": "The job that sets the daily Maps limit failed. The last limit it set still stands. It tries again every hour.", "mimeType": "text/markdown" },
  "conditions": [{ "displayName": "A run failed", "conditionMatchedLog": { "filter": "resource.type=\"cloud_scheduler_job\" AND resource.labels.job_id=\"$NAME\" AND severity>=ERROR" } }],
  "combiner": "OR",
  "alertStrategy": { "notificationRateLimit": { "period": "43200s" }, "autoClose": "86400s" },
  "notificationChannels": ["$CHANNEL"]
}
END_OF_POLICY
  gcloud alpha monitoring policies create --project="$MAPS_PROJECT" --policy-from-file="$CODE/policy.json" --format=none
fi

echo
echo "All done. The limit is set, and the job runs at five past every hour."
