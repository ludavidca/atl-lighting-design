---
name: failing-test-first
description: Use when fixing a bug. Reproduce it in a test that fails before changing the code.
---

# Failing test first

1. Reproduce the bug.
2. Write a test for the correct behaviour. Run it and see it fail for the expected reason. A review finding becomes a new row in an existing test where it fits, not a new test or section.
3. Find the first place the code went wrong and fix it there. A guard where the symptom shows is a fix only if that state is legitimate.
4. Run the test again, then the whole suite.
5. Commit the failing test before the fix, and put both outputs in the pull request.

If a test would be impractical (visual or device-only faults), say so and record the manual steps that showed it failing and then passing.
