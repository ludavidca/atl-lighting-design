---
name: no-comments
description: Remove comments and suppressions the project rules do not allow. Use before opening a pull request, or when asked to clean up comments.
---

# No comments

1. Start the `comment-reviewer` agent on the caller's files or diff. With none given, the scope is the branch diff against `main`.
2. Check its report against the code. Reject anything outside the scope, or a deletion of a comment that meets one of its three allowed reasons.
3. Delete the flagged comments. Do not reword them into shorter ones.
4. Make each accepted reshape with the smallest change in scope, and remove any suppression by fixing what it hid. Report out-of-scope ones; do not fix them.
5. If a kept comment warns against changing something, suggest a test or type that would enforce it instead.
6. Run the tests and lint, then report what was deleted, reshaped, kept and left open.
