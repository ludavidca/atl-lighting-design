---
name: subtract-first
description: Use before adding a feature, refactoring or rewriting. Remove what is not needed, then build on what is left.
---

# Subtract before you add

- First remove dead code, unused options and duplicate paths in the area you are changing.
- Reuse or widen a shared component before writing a similar one.
- Build only what the ticket asks for. No options or guards for cases nobody has.
- Delete an empty stub unless the ticket asks for it.

Stay inside the files your ticket owns. Report other clean-up as a follow-up.
