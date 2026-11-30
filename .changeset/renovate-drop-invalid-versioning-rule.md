---
'@bfra.me/.github': patch
---

Drop the `aquasecurity/trivy-action` package rule from the Renovate config: its only setting, `versioning: 'github-releases'`, is a datasource rather than a versioning scheme, so Renovate rejected the config and skipped the repository on every run.
