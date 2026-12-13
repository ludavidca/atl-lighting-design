---
name: validate-at-boundaries
description: Use when designing types or handling data from content files, forms, requests, environment variables or outside services.
---

# Validate at boundaries, type strictly inside

Data from outside is `unknown` until parsed: content files, editor input, function requests, route parameters, environment variables, service responses.

- Parse it once, where it enters, into a typed value. Fail loudly there.
- Inside, trust the types. No second validation and no redundant null checks.
- Derive types from the schema that owns the shape; do not write a parallel one.
- Make wrong states impossible to express: unions over flag combinations, exhaustive switches.
- No `any`, and no casts to silence the compiler.
- Keep logic in plain functions; keep framework code thin around them.
