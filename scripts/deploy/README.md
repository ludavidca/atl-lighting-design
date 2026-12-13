# Deploying

`.github/workflows/deploy.yml` and `preview.yml` do it all; nobody deploys by hand.

- **Pull request:** the Deploy workflow builds the site with no Google access and keeps it as an artifact. When that succeeds, the Preview workflow (always `main`'s copy, which a pull request cannot change) puts those files on a preview channel `pr-<number>`, comments the link and smoke tests it without credentials. It runs no code from the pull request. The channel is kept for 7 days after the last push.
- **Merge or publish to `main`:** if every file changed since the last successful deploy is under `content/`, it validates, builds and smoke tests; otherwise it runs `npm run check`. Then it deploys Hosting, Functions and Storage rules to `https://atl-lighting-design-v2.web.app` and smoke tests the live site. A failure before the deploy step leaves the live site as it was.
- **One at a time:** a newer push cancels an older one that is still being checked. A deploy that has started always finishes; the newest waiting one goes next.

## One-time setup (David)

GitHub signs in to Google Cloud without a key file, and only from this repository:

- `github-preview` (Firebase Hosting admin) can be used only by `main`'s Preview workflow. Hosting admin could also release to the live site; only that workflow's fixed steps hold it.
- `github-deploy` (Hosting, Cloud Functions and Rules) can be used only by `main`'s Deploy workflow on a push to `main`. It may act as `functions-runtime` and no other account.
- `functions-runtime` is what Cloud Functions run as. It starts with no roles; the tickets that add functions give it what they need and set it as the functions' `serviceAccount`.

Before the first deploy from `main`, the project must be on Blaze and have its default Storage bucket (Firebase console → Storage → Get started). Then run this once, signed in to `gcloud` as the account that owns the project:

```sh
gcloud auth login
scripts/deploy/setup-github-deploy.sh
```

`DRY_RUN=1 scripts/deploy/setup-github-deploy.sh` prints the commands without running them. Running it again is safe: if the first deploy fails with a missing permission, add the role to the script and run it again.

## Rolling back

The live site keeps its last 10 releases. Each release message is the commit it came from.

1. Firebase console → Hosting → Release history → the release to go back to → three dots → **Roll back**.
2. Or from a terminal: `npx firebase hosting:clone atl-lighting-design-v2:@VERSION_ID atl-lighting-design-v2:live` (the version ID is in the release history).
3. Then revert the bad commit on `main` in a pull request, so the next deploy doesn't bring it back. Functions and rules only roll back this way.
