# Review checklist

## How a review runs
- Every pull request, every time, including small fixes. No reviewer, no merge.
- Reviewers are new sessions started by the orchestrator, never by the worker. They get the ticket, the diff, this file and the running preview; not the worker's reasoning or chat.
- Two reviewers on every change, working separately: **A** and **B**. Changes on screen add the **design reviewer**.
- Each answers every line: pass, fail (with file and line, or screenshot) or not applicable. "Looks good" alone is not a review.
- After fixes, the same checks run again on the new diff. Three rounds at most, then rethink.

## Reviewer A: does it do what the ticket says?
1. Each requirement and "Done when" item is met; run it, don't trust the description.
2. Every listed test case exists, tests behaviour, and fails without the change.
3. `npm run check` passes when you run it yourself.
4. Try the edge cases: empty, very long, missing photo, both languages, phone width, keyboard, slow network, JavaScript off.
5. Nothing outside the ticket: no extra features, no files it doesn't own.

## Reviewer B: is the code sound?
1. Types come from `shared/schema/`; input checked where it enters.
2. Logic is in pure functions; components only display.
3. An existing shared part is reused; no copy-paste; no abstraction used once.
4. No hard-coded text, no Google at runtime on public pages, no Firebase outside `/admin`.
5. Errors are handled and readable; no swallowed failures, `any`, or lint suppressions.
6. No secrets; permissions and paths checked (risky changes also get `/security-review`).
7. Comments follow `AGENTS.md`.

## Design reviewer
1. Screenshots at 390 and 1440 wide, English and Chinese, beside the reference: layout, alignment, spacing, type, colour.
2. Every state: hover, focus, open menu, empty, loading, error.
3. Transitions: frames and timing against the reference; no black flash, no layout jump; reduce motion works.
4. Take your own screenshots from the preview; don't rely on the worker's.

## Report
Verdict (pass or changes needed), then findings ranked, each with where and why it matters.
