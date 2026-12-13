---
name: review
description: Get an independent review of a change against its ticket before it merges. Use when a change is finished, before opening or merging a pull request, or when asked to review a branch or diff.
---

# Review

The writer of a change does not review it.

1. Start one `reviewer` agent, with a fresh context, never a fork. Give it the ticket, the worktree path and the diff scope. Do not give it your conclusions or what you think is fine.
2. Check each finding: rerun its command, or read the line against the quoted rule. Reject one only with evidence, and say why.
3. Fix every High and Medium finding (ranks in `.claude/REVIEW.md`); Low and Nit are optional. For a behaviour fault, turn the demonstration into a test first: a new row in an existing test where it fits, not a new test or section.
4. Send the same agent the new diff, and repeat until no High or Medium finding is left.
5. Put the verdict, the criteria status and any open or rejected findings in the pull request description.

One reviewer only. Do not add more for a second opinion.
