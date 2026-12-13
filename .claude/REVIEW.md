# Review checklist

## How a review runs
- Every pull request, every time, including small fixes. No reviewer, no merge.
- Reviewers are new sessions started by the orchestrator, never by the worker. They get the ticket, the diff, this file and the running preview; not the worker's reasoning or chat.
- Two reviewers on every change, working separately: **A** and **B**. Changes on screen add the **design reviewer**.
- Each answers every line: pass, fail (with file and line, or screenshot) or not applicable. "Looks good" alone is not a review.
- Rank every finding:
  - **High**: breaks the site, loses data, publishes what it shouldn't, exposes secrets or private data, or misses a ticket requirement.
  - **Medium**: a real problem a visitor or editor would notice, a broken rule in `CLAUDE.md`, or a listed behaviour left untested.
  - **Low**: real but minor; hardening against unlikely input.
  - **Nit**: style or preference.
- High and Medium need changes. The worker fixes them and the same reviewers check the new diff, round after round, until none are left. Low and Nit need no reply.

## Reviewer A: does it do what the ticket says?
1. Each requirement and "Done when" item is met; run it, don't trust the description.
2. Every behaviour the ticket lists is tested, the tests check behaviour, and they fail without the change. A listed case does not need its own test.
3. `npm run check` passes when you run it yourself.
4. Try the edge cases that apply to this change: empty, very long, missing photo, both languages, phone width, keyboard, slow network, JavaScript off. Report a missing test only when a real behaviour is untested.
5. Nothing outside the ticket: no extra features, no files it doesn't own.

## Reviewer B: is the code sound?
1. Types come from `shared/schema/`; input checked where it enters.
2. Logic is in pure functions; components only display.
3. An existing shared part is reused; no copy-paste; no abstraction used once.
4. No hard-coded text, no Google at runtime on public pages, no Firebase outside `/admin`.
5. Errors are handled and readable; no swallowed failures, `any`, or lint suppressions.
6. No secrets; permissions and paths checked (risky changes also get `/security-review`).
7. Comments follow `.claude/CLAUDE.md`.
8. Tests are lean: no overlapping or duplicate tests, no groups named after reviews or fixes, no tests of library behaviour or exact wording, one set of test data, test code not far longer than the code.

## Design reviewer
1. Screenshots at 390 and 1440 wide, English and Chinese, beside the reference: layout, alignment, spacing, type, colour.
2. Every state: hover, focus, open menu, empty, loading, error.
3. Transitions: frames and timing against the reference; no black flash, no layout jump; reduce motion works.
4. Take your own screenshots from the preview; don't rely on the worker's.

## Adversarial reviewer
Added for any change to something that needs admin rights: `functions/` (sign-in, publishing, uploads, anything that sends email), code that writes JSON under `content/` or checks it, `layers/admin/`, `storage.rules`, `firebase.json` and deploy workflows. It works alongside A and B and assumes the caller is hostile.
1. Every privileged action refuses a missing, bad, unverified or non-allowed sign-in, checked on the server, not only in the editor.
2. A signed-in caller cannot do more than the action allows: write outside `content/` and photo storage, delete or overwrite other files, or choose a commit, path or email recipient it shouldn't.
3. Input is checked against `shared/schema/` on the server: extra fields, wrong types, very large values, `..` paths, script or HTML in text.
4. Repeating, racing or interrupting a call cannot leave half-written content, lose an edit or send email again and again.
5. Errors and logs show no secrets, tokens or private addresses.
6. Each fault is shown with a failing test or command against fakes or the emulators, never the live project or a real inbox. A check that was not run is reported as not run.

## Report
Verdict: changes needed if any High or Medium finding is open, otherwise pass. Then findings, each with its rank (High, Medium, Low or Nit), where, and why it matters.
