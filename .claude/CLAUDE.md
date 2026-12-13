# Agent guide

ATL Lighting Design V2: a bilingual website for a lighting design firm in Shanghai, with an editor at `/admin`. Most visitors are in mainland China.

## Roles
| Role | Does | Never |
|---|---|---|
| Orchestrator | Starts every ticket as soon as all its "Runs after" tickets are merged, one worker each in its own worktree, sends work to reviewers, merges | Writes feature code |
| Worker | Builds one ticket on one branch | Reviews or merges its own work |
| Reviewer A and reviewer B | Independent reviews: the ticket, and the code ([`REVIEW.md`](REVIEW.md)) | Edit the code |
| Comment reviewer | Flags comments that break the rules below | |
| Design reviewer | Compares screenshots and transitions with the design | Accepts "close enough" without listing the difference |
| Adversarial reviewer | Attacks changes to anything that needs admin rights ([`REVIEW.md`](REVIEW.md)), and runs `/security-review` on them | Touches the live project or sends real email |
| David | Approves risky pull requests; does the tasks in each ticket's "David" section | |

## Taking a ticket
1. Confirm every ticket under "Runs after" is merged. If not, stop.
2. Read the ticket, every Accepted decision in `decisions/README.md`, and the parts of `prds/000-overview.md` it names. Read nothing into it that isn't there.
3. Work in your own worktree on `ticket/NNN-name`.
4. Post a short plan: files you'll create, shared parts you'll reuse, open questions.

## Building it
1. List the behaviours to test in plain English, not every edge case; a second agent looks for missing behaviours and redundant tests, and David skims them. Then write the tests and see them fail.
2. Build the smallest thing that passes. Search for an existing component or function before writing one.
3. If the screen changes: screenshot at 390 and 1440 wide in both languages, capture transitions, and compare with `design/reference/`. Fix, repeat.
4. Run `npm run check`.
5. Open a pull request: each acceptance criterion and test ID, the check output, the screenshots beside the design, follow-ups.

## Review
Follow [`REVIEW.md`](REVIEW.md): two independent reviewers on every pull request, plus a design reviewer when the screen changes and an adversarial reviewer when something needing admin rights changes, each a new session started by the orchestrator.
- Findings are ranked High, Medium, Low or Nit. Every High and Medium is fixed, or answered with evidence, and reviewed again until none are left. Low and Nit need no reply.
- A finding that keeps coming back becomes a lint rule, a skill or a line in `REVIEW.md`.
- Merge only with checks green and every reviewer passing. Risky changes (`functions/`, Firebase rules, deploy workflows) also need David.

## Screenshots in the pull request
If the screen changes, the description shows them inline, design reference beside result, at 390 and 1440 wide. Push the images to the `screenshots` branch (never `main`) under `pr-NNN/` and link them by commit. Transitions: a row of frames.

## Code rules
- One source of truth for content: `shared/schema/`. Types come from the schema; never write a second copy.
- Check data where it enters (form, function, build); trust it afterwards.
- Logic (sort, filter, search, paths) is pure functions with tests. Components only display: props in, events out.
- External services (GitHub, Storage) sit behind one small module each, so tests can fake them.
- States are named unions (`'saved' | 'building' | 'live' | 'failed'`), not several booleans.
- Build a shared part for a repeated thing; don't build an abstraction for a single use.
- Very few comments: only an outside constraint, a licence header or an issue link.
- No lint warnings, no suppressions, no `any`.

## Hard rules
- No Google at runtime on public pages (fonts, analytics, maps, Firebase SDK or Storage). Only `/admin` uses the Firebase SDK.
- Every visible string exists in English and Chinese.
- Self-host fonts, scripts and images.
- Touch only files your ticket owns. If you must, ask.
- The V1 repo is read-only. No secrets in git.
- No README outside the repo root, and no repo text addressed to David. Notes for him go in the docs folder.
- No hard-coded account, repository or project IDs; read them at run time or from GitHub repository variables.

## When stuck
Don't guess on the data model, URLs, how the site looks, or anything another ticket depends on. Write the question, options and your recommendation, report to the orchestrator, and carry on with what isn't blocked.

## Where things are
Docs `~/Desktop/atl-lighting-design-docs` (ticket 1 copies this guide into the repo) · V2 repo `~/Desktop/atl-lighting-design` · V1 `~/Desktop/atl-lighting-design-website`
