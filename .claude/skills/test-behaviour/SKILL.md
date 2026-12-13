---
name: test-behaviour
description: Use when writing, changing or reviewing a test. Assert what users of the code can observe, not how it does it.
---

# Test behaviour, not implementation

Test what a caller or visitor can observe: return values, errors, rendered output, stored data, requests sent to outside services. Private helpers and call order are not behaviour.

A test must pass both checks:

- Break the behaviour: the test fails.
- Rewrite the internals with the same results: the test still passes.

Rewrite or delete tests that fail either. Take expected values from the requirement, never from the code under test. Pair "this never happens" with a case where it does.

## Keep the suite small

- One test per behaviour. Merge tests that check the same rule; put variations in an `it.each` table.
- Group by behaviour, never by review round or fix.
- One set of test data, never a second copy.
- Don't test the libraries we use (zod, Vue), exact message wording, file lists or fixture contents.
- Before adding a test, see if an existing one can take another row.
- If the test code is much longer than the code it tests, cut it.
