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
