---
'renovate-changesets': minor
---

Write a `minor` bump instead of `major` when the release target is still on a `0.x` version, so a Renovate major dependency update (security updates included) no longer promotes the package to `1.0.0`. `minor`, `patch` and targets at `1.0.0` or later are unchanged, and a target whose version cannot be read keeps the classified bump.
