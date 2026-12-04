---
'@bfra.me/.github': patch
---

Run the Renovate changeset workflow and its template on `pull_request`, because GitHub now blocks `pull_request_target` on public repositories by default. The reusable workflow checks out its action at its own commit (`job.workflow_sha`) instead of the caller's ref, so callers on `pull_request` get the pinned action.
