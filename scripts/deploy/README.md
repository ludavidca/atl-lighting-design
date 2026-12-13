# Deploying

`.github/workflows/deploy.yml` does it all; nobody deploys by hand.

- **Pull request:** builds the site, puts it on a preview channel `pr-<number>` and comments the link. The channel is kept for 7 days after the last push.
- **Merge or publish to `main`:** if every file changed since the last successful deploy is under `content/`, it validates, builds and smoke tests; otherwise it runs `npm run check`. Then it deploys Hosting, Functions and Storage rules to `https://atl-lighting-design-v2.web.app` and smoke tests the live site. A failure before the deploy step leaves the live site as it was.
- **One at a time:** a newer push cancels an older one that is still being checked. A deploy that has started always finishes; the newest waiting one goes next.

## One-time setup (David)

GitHub signs in to Google Cloud without a key file. Run once, signed in to `gcloud` as the account that owns the project, after the project is on Blaze:

```sh
gcloud auth login
scripts/deploy/setup-github-deploy.sh
```

`DRY_RUN=1 scripts/deploy/setup-github-deploy.sh` prints the commands without running them. Running it again is safe.

## Rolling back

The live site keeps its last 10 releases. Each release message is the commit it came from.

1. Firebase console → Hosting → Release history → the release to go back to → three dots → **Roll back**.
2. Or from a terminal: `npx firebase hosting:clone atl-lighting-design-v2:@VERSION_ID atl-lighting-design-v2:live` (the version ID is in the release history).
3. Then revert the bad commit on `main` in a pull request, so the next deploy doesn't bring it back. Functions and rules only roll back this way.
