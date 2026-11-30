import type {WorkspacePackage} from './multi-package/types.js'

type BumpType = 'patch' | 'minor' | 'major'

/**
 * Cap a `major` bump to `minor` when the release target is still on a `0.x` version.
 *
 * Changesets turns a `major` bump on `0.x` into `1.0.0`, which promotes the package to stable. A
 * Renovate major update of a dependency says nothing about that decision, so the action keeps a
 * `0.x` package on `0.x`. The cap applies to every update, security updates included. `minor`,
 * `patch` and packages at `1.0.0` or later are untouched, and a version that cannot be read leaves
 * the bump as classified.
 */
export function capZeroMajorBump(bump: BumpType, targetVersion: string | undefined): BumpType {
  if (bump !== 'major') return bump
  return hasZeroMajor(targetVersion) ? 'minor' : bump
}

/**
 * Build the per-target cap for the release targets the workspace analyzer already discovered. A
 * target that was not discovered has no readable version, so its bump stays as classified.
 *
 * Discovery can list one name more than once, including copies with `workspaceMember: false`. The
 * workspace member wins, and a non-member is used only when no member has that name, which is the
 * order the target lookup in `run-generation.ts` follows.
 */
export function createZeroMajorCap(
  packages: Pick<WorkspacePackage, 'name' | 'version' | 'workspaceMember'>[],
): (packageName: string, bump: BumpType) => BumpType {
  const members = new Map<string, string | undefined>()
  const nonMembers = new Map<string, string | undefined>()
  for (const pkg of packages) {
    // The first entry per name wins in each group, as `find` does in the target lookup.
    const group = pkg.workspaceMember === false ? nonMembers : members
    if (!group.has(pkg.name)) group.set(pkg.name, pkg.version)
  }
  return (packageName, bump) =>
    capZeroMajorBump(
      bump,
      members.has(packageName) ? members.get(packageName) : nonMembers.get(packageName),
    )
}

function hasZeroMajor(version: string | undefined): boolean {
  if (version == null) return false
  // A full `0.<minor>.<patch>` core: `0.3.2`, `0.0.0-beta.1`, `v0.1.0`; not `10.0.0`, `^0.3.2` or `0.3`.
  return /^v?0\.\d+\.\d+(?:[+-]|$)/u.test(version.trim())
}
