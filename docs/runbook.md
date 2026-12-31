# Runbook

How to keep the site running and put things back when they go wrong. Commands run from the repo root.

Sign in once per computer:

```bash
gcloud auth login
gcloud auth application-default login
gh auth login
```

Then run these two lines in every new terminal window. The commands below use them:

```bash
export PROJECT=$(node -p "JSON.parse(fs.readFileSync('.firebaserc')).projects.default")
export PHOTO_BUCKET=$(gh variable get PHOTO_BUCKET)
```

What is kept where:

| Thing | Where | How it comes back |
|---|---|---|
| Text, order, categories | `content/` in git | every publish is a commit; revert it |
| Original photos | `originals/` in the photo bucket | an older version for 30 days, soft delete for 30 more, then the local backup |
| Resized photos | `derived/` in the photo bucket | made again from the original |
| The live site | Firebase Hosting, last 5 releases | roll back a release |
| Unpublished edits | the editor's browser on that computer | nowhere else |

## Roll back the live site

Use this when a deploy broke the site and you need it back now.

1. Firebase console › Hosting › Release history. Each release's message is its commit. On the last good one: ⋮ › Roll back.
2. Then undo the commit that caused it (next section, or a pull request that reverts it for code). Until then, the next push to `main` deploys the broken version again.

Functions and Storage rules do not roll back from the console. Revert the commit and let the deploy run.

## Undo a bad edit

A publish is one commit on `main` that changes only `content/`. Undoing it is a new commit; history is never rewritten.

```bash
git switch main && git pull
git log --oneline -10 -- content/
git revert --no-edit <commit>
git push
```

The push runs the content check, build and deploy (a few minutes). The editor shows "changed elsewhere" for an item someone has open; reloading the editor picks up the restored text. If the revert reports a conflict, a later publish changed the same file: revert the later commits too, newest first.

## Restore a photo

Originals are never changed or deleted by the editor, so a missing original means someone deleted it in the console. Find its id in the project's file under `content/` (`"id"` inside the image).

Deleted in the last 30 days, it is still there as an older version. List the versions, then copy the newest one back:

```bash
gcloud storage ls --all-versions "gs://$PHOTO_BUCKET/originals/<id>"
gcloud storage cp "gs://$PHOTO_BUCKET/originals/<id>#<generation>" "gs://$PHOTO_BUCKET/originals/<id>"
```

If nothing is listed, soft delete keeps it for 30 days more:

```bash
gcloud storage ls --soft-deleted "gs://$PHOTO_BUCKET/originals/<id>"
gcloud storage restore "gs://$PHOTO_BUCKET/originals/<id>#<generation>"
```

After that, from the local backup:

```bash
npm run backup -- /Volumes/<drive>/atl-photos --restore <id>
```

Whichever way, restoring the original makes its uncropped sizes again within a few minutes. If `derived/` was lost too, a cropped or rotated photo also needs its crop saved again in the editor. Then publish anything (or re-run the last deploy in GitHub › Actions) so the build picks them up.

## After loosening a photo limit

A photo is named by its content, so adding the same file again reuses the upload and shows its stored refusal (`derived/<id>/error.json`) without checking it again. After raising a limit (pixels, size or types), process each refused photo again, so the new limit applies. List the refusals, then upload each refused original again; on success the function deletes its `error.json`:

```bash
gcloud storage ls "gs://$PHOTO_BUCKET/derived/**/error.json"
gcloud storage cp "gs://$PHOTO_BUCKET/originals/<id>" /tmp/<id>
gcloud storage cp /tmp/<id> "gs://$PHOTO_BUCKET/originals/<id>"
```

Copying the object onto itself in one step is refused, so it goes through a local copy. Then press Retry on the photo in the editor, or add it again.

## Back up the photos

Once a month, with the backup drive plugged in:

```bash
export PHOTO_BUCKET=$(gh variable get PHOTO_BUCKET)
npm run backup -- /Volumes/<drive>/atl-photos
```

It checks every photo already on the drive against `checksums.json` in the same folder, copies the ones that are missing or damaged, and lists any it could not copy (run it again for those). It also lists any damaged, missing or unreadable copy of a photo that is no longer in Storage, and exits with 1 every time until that is put right:

1. Follow [Restore a photo](#restore-a-photo) up to the local backup step: Storage keeps a deleted photo for up to 60 days. Once it is back, run the backup again.
2. If Storage no longer has it, put a good copy from another backup in the folder under the same name.
3. If there is no other copy either, the photo is lost. Remove its entry from `checksums.json` to stop the report.

Keep `checksums.json`: a restore needs it. Content needs no backup of its own: every clone of the repo has its whole history.

## Renew the GitHub token

When it expires, Publish fails with "Could not reach GitHub".

1. GitHub › Settings › Developer settings › Fine-grained tokens › generate a new one. Repository access: only this repository. Permissions: Contents read and write, Actions read. Expiry: one year, and put the date in the calendar.
2. Store it from a terminal (paste when asked, never into a chat):

   ```bash
   npx firebase functions:secrets:set GITHUB_TOKEN --project "$PROJECT"
   ```

3. Re-run the latest Deploy in GitHub › Actions so the functions pick up the new version. Delete the old token.

## Add or remove an editor

Sign-up is turned off, so only accounts made here can sign in. Run:

```bash
npm run grant-editor -- person@example.com
npm run grant-editor -- person@example.com --create
npm run grant-editor -- person@example.com --remove
```

Without `--create`, an email with no account is refused, so a typo never makes someone else an editor. With `--create`, the script prints the exact address and creates the account only after you type `yes`. Editor rights belong to the email they were granted for: if the account's email ever changes, publishing and uploads stop until you grant the new address. Granting also signs the person out everywhere and replaces any password on the account with a random one nobody knows, so a password someone set up with that email beforehand stops working. They sign in at `/admin` with a link sent to that email; the link proves the address, and only then do publishing and uploads work. A removed editor is signed out everywhere, and publishing and uploads stop within the hour.

Editors granted before the editor-email check was added can't publish or upload with the new server until they are granted again. Do it before that change is merged:

1. From the branch that adds the check, run `npm run grant-editor -- <email>` for each existing editor. The running server ignores the extra claim, so nothing breaks yet.
2. Each editor signs in to `/admin` again with a new link.
3. Merge and deploy straight away.

If sign-in emails stop arriving (for example the daily email limit is reached), make a link yourself and send it to the editor another way:

```bash
npm run send-sign-in-link -- person@example.com
```

It prints the link and sends nothing. The link opens `https://<project>.web.app/admin`; if the editor lives at another address, set it first, for example `EDITOR_URL=https://example.com/admin npm run send-sign-in-link -- person@example.com`. The link works once. The editor opens it on the computer they edit from and enters their email when asked.

### Bot check on sign-in emails

reCAPTCHA Enterprise guards the "send sign-in link" button (Firebase console › Authentication › Settings › reCAPTCHA, email/password provider). It loads only in `/admin`; public pages never load it, and `npm run check:output` fails if they do. Audit mode still loads Google's reCAPTCHA script before every send, so an editor who can't reach Google (in China without the VPN) can't send a link in either mode; the editor then shows "Couldn't reach the security check". Start it in **Audit** mode. After a week in which the editor signs in without trouble and the audit metrics show real sends scoring well, switch it to **Enforce**. If the editor then shows "The security check did not finish", switch back to Audit and look at the scores.

## Alerts

- **Uptime:** a free monitor (UptimeRobot or Better Stack) checks `/` and `/cn/` every 5 minutes and emails when either fails. To test it, add a third check on a page that does not exist, wait for the email, then delete that check.
- **Budget:** Google Cloud console › Billing › Budgets should list a $5 budget with email alerts turned on. It warns; it does not stop charges.
- **Deploys:** GitHub emails whoever triggered a failed run. The editor shows "not live yet".

## Storage protection (set up once)

```bash
gcloud storage buckets update "gs://$PHOTO_BUCKET" --versioning --soft-delete-duration=30d
cat > /tmp/lifecycle.json <<'JSON'
{"rule": [{"action": {"type": "Delete"}, "condition": {"isLive": false, "daysSinceNoncurrentTime": 30}}]}
JSON
gcloud storage buckets update "gs://$PHOTO_BUCKET" --lifecycle-file=/tmp/lifecycle.json
gcloud storage buckets describe "gs://$PHOTO_BUCKET" --format="yaml(versioning,soft_delete_policy,lifecycle)"
```

A deleted photo stays as an older version for 30 days, then in soft delete for 30 more. Both are billed as storage until they go.

## Settings the deploy keeps

Two live settings that photo uploads need. Each deploy checks them at the end and puts them back if they are missing; if the deploy account may not, the run's summary shows the exact command for a project owner.

- **Storage events reach `photoUploaded`.** The trigger's service account needs the Cloud Run invoker role on the function (`scripts/deploy/trigger-invokers.sh`). Without it uploaded photos are never resized: Eventarc gets a 403 before the function runs, so the function logs nothing.
- **The editor can read photo details from the bucket.** `storage.cors.json` allows GET from `https://<project>.web.app` and `https://<project>.firebaseapp.com` (`scripts/deploy/storage-cors.sh` fills in the project). The deploy replaces the bucket's whole CORS list with this file, so an origin added by hand in the console is removed. If the editor moves to a custom domain, add `https://<domain>` to the file's `origin` list, or the editor cannot read `derived/*/meta.json` there.

The local emulators check neither, so `npm run check` passes without them; only the live project shows the problem.

## Every month

1. Merge Dependabot's two grouped pull requests (npm, GitHub Actions) once their checks pass. If one fails, close it and note the failing package; the next month tries again.
2. Back up the photos (above).
3. Check the GitHub token's expiry date.

## Move hosting

Public pages are plain files with photos and fonts inside the build, so they can be served from anywhere. Firebase keeps the editor, sign-in, functions and photo storage. The planned move, once needed, is Alibaba Cloud OSS with its CDN: Hong Kong first (no ICP filing), then mainland and global once ATL has an ICP number, with the ICP and PSB numbers in the footer.

1. Create the bucket and CDN, a budget alert, and an upload role limited to that bucket.
2. Add a deploy step that uploads `.output/public` there after the build, next to the Firebase Hosting deploy.
3. Point the domain: DNS TXT record for verification, a CNAME to the CDN, and a certificate.
4. Keep the editor at its Firebase address, and update the editor address on the printed help sheet.

OSS keeps no release list, so a rollback there means redeploying an earlier build: keep the last few `.output/public` builds as GitHub Actions artifacts.
