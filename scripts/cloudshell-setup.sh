#!/usr/bin/env bash
# Google Cloud Shell-də işə salın (https://shell.cloud.google.com), layihə sahibi hesabı ilə.
# Service account-a Firestore qaydalarını yükləmək və Firebase-i idarə etmək üçün lazım olan rolları verir.
set -euo pipefail
PROJECT=vacationscheduluer
SA="firebase-adminsdk-fbsvc@${PROJECT}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT"
for ROLE in roles/firebase.admin roles/firebaserules.admin roles/datastore.owner roles/firebaseauth.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:${SA}" --role="$ROLE" --condition=None --quiet >/dev/null
  echo "✓ $ROLE"
done
gcloud services enable firestore.googleapis.com firebaserules.googleapis.com identitytoolkit.googleapis.com --quiet
echo "Hazırdır. İndi 'npm run rules' Firestore qaydalarını yükləyə bilər."
