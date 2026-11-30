# Renovate Changesets Action

This GitHub Action automatically generates changeset files for Renovate dependency updates. It supports GitHub Actions, NPM packages, and Docker images.

## Features

- **Multi-platform support**: GitHub Actions, NPM, Docker, and custom dependency types
- **Configurable**: Use inline config or config files to customize behavior
- **Smart detection**: Automatically detects update types based on changed files
- **Flexible templates**: Custom changeset templates for different update types

## Usage

```yaml
- name: Create Renovate Changeset
  uses: ./.github/actions/renovate-changesets
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
    config: |
      updateTypes:
        github-actions:
          changesetType: patch
          filePatterns:
            - '.github/workflows/**/*.yaml'
            - '.github/actions/**/action.yaml'
        npm:
          changesetType: patch
          filePatterns:
            - '**/package.json'
            - '**/pnpm-lock.yaml'
      defaultChangesetType: patch
```

## Inputs

| Input | Description | Required | Default |
| --- | --- | --- | --- |
| `config-file` | Path to configuration file | No | - |
| `config` | Inline configuration (JSON/YAML) | No | - |
| `comment-pr` | Post a comment on the PR with changeset details | No | `false` |
| `target-package` | Optional override for the changeset release target used for fallback updates (e.g. `github-actions` manager updates that don't touch any workspace member). When unset, the action auto-resolves a non-private workspace package — see [`target-package` and private workspace roots](#target-package-and-private-workspace-roots) for the full resolution order. | No | - |
| `token` | GitHub token for API access | No | `${{ github.token }}` |
| `working-directory` | Working directory | No | `.` |

### `target-package` and private workspace roots

When Renovate opens a PR that touches files outside any workspace member (for example, a `github-actions` manager update modifying `.github/workflows/*.yaml`), the action falls back to a single workspace-level changeset. By default, the fallback resolution is:

1. The workspace root, if it is **not** marked `"private": true`.
2. Otherwise, the first non-private workspace member discovered.
3. Otherwise, the repository slug.

Set `target-package` to override this resolution explicitly when the automatic selection isn't what you want — for example, in monorepos with multiple publishable packages where "first non-private member" isn't deterministic enough, or where you want a specific package (e.g. a CLI) to absorb orchestration bumps. Most consumers with a single publishable package or a private root plus one public member can leave it unset:

```yaml
- uses: bfra-me/.github/.github/actions/renovate-changesets@abb57164065c549e7e2867c21dd045e677c53bec # renovate-changesets@0.2.33
  with:
    target-package: "@my-scope/cli"
```

Each release of this action is tagged `renovate-changesets@{ver}`. The repository tag `v{ver}` is cut only when the root package also has pending changesets, so a release may produce the action tag alone. Renovate's built-in `github-actions` manager resolves only the `v{ver}` family, so a SHA pin commented with the action version receives no updates unless the consuming repository adds a regex `customManager` using `extractVersionTemplate: '^renovate-changesets@(?<version>.+)$'`. Consumers of the reusable workflow below do not need one — it resolves the action by self-checkout.

The same input is forwarded by the reusable `bfra-me/.github/.github/workflows/renovate-changeset.yaml` workflow, so consumers of the reusable workflow can pass it directly:

```yaml
jobs:
  renovate-changeset:
    uses: bfra-me/.github/.github/workflows/renovate-changeset.yaml@v4
    with:
      target-package: "@my-scope/cli"
    secrets: inherit
```

### Bump types for `0.x` release targets

The action classifies a dependency update as `major` when the dependency crosses a major version (or its version cannot be compared). Changesets turns a `major` bump on a `0.x` package into `1.0.0`, and a dependency update should not decide that a package is stable. So when a release target's current version has major `0`, the action writes `minor` instead of `major`. This also applies to security updates.

`minor` and `patch` bumps are never changed, and neither are targets at `1.0.0` or later. In a changeset with several release targets, the rule applies per target. If a target's version cannot be read (the target is not a discovered workspace package, or its version is not a valid semver version), the bump stays as classified. Bump the package to `1.0.0` deliberately with a hand-written `major` changeset.

## Outputs

| Output               | Description                     |
| -------------------- | ------------------------------- |
| `changesets-created` | Number of changesets created    |
| `changeset-files`    | List of created changeset files |

The action will also post a comment on the pull request with details about the changeset when `comment-pr` is enabled. This comment includes:

- A summary of the changeset
- The list of releases that will be updated
- Whether this is a dry run or an actual changeset

## Configuration

The action can be configured using either a configuration file or inline configuration. The configuration supports:

### Update Types

Define different dependency types and how they should be handled:

```yaml
updateTypes:
  github-actions:
    changesetType: patch
    filePatterns:
      - ".github/workflows/**/*.yaml"
      - ".github/actions/**/action.yaml"
    template: "Update GitHub Actions {dependencies}{version}"
  npm:
    changesetType: patch
    filePatterns:
      - "**/package.json"
      - "**/pnpm-lock.yaml"
  docker:
    changesetType: patch
    filePatterns:
      - "**/Dockerfile"
      - "**/docker-compose.yaml"
```

### Default Configuration

```yaml
updateTypes:
  github-actions:
    changesetType: patch
    filePatterns:
      - ".github/workflows/**/*.yaml"
      - ".github/workflows/**/*.yml"
      - ".github/actions/**/action.yaml"
      - ".github/actions/**/action.yml"
  npm:
    changesetType: patch
    filePatterns:
      - "**/package.json"
      - "**/package-lock.json"
      - "**/pnpm-lock.yaml"
      - "**/yarn.lock"
  docker:
    changesetType: patch
    filePatterns:
      - "**/Dockerfile"
      - "**/docker-compose.yaml"
      - "**/docker-compose.yml"
defaultChangesetType: patch
```

## Examples

### Basic Usage

```yaml
- name: Create Renovate Changeset
  uses: ./.github/actions/renovate-changesets
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
```

### With Custom Configuration

```yaml
- name: Create Renovate Changeset
  uses: ./.github/actions/renovate-changesets
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
    config-file: .github/renovate-changesets.yaml
```

### With Inline Configuration

```yaml
- name: Create Renovate Changeset
  uses: ./.github/actions/renovate-changesets
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
    config: |
      updateTypes:
        github-actions:
          changesetType: minor
          template: 'chore: update GitHub Actions dependencies'
        npm:
          changesetType: patch
          template: 'chore: update NPM dependencies'
      defaultChangesetType: patch
      excludePatterns:
        - '**/test/**'
```

### With PR Comments

```yaml
- name: Create Renovate Changeset (No Comments)
  uses: ./.github/actions/renovate-changesets
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
    comment-pr: true
```

## Development

To build the action:

```bash
cd .github/actions/renovate-changesets
pnpm install
pnpm build
```

To run tests:

```bash
pnpm test
```

To run linting:

```bash
pnpm lint
```

## License

MIT
