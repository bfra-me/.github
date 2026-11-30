import type {Config} from '../src/action-config'
import type {WorkspacePackage} from '../src/multi-package/types'
import type {RenovatePRContext} from '../src/renovate-parser'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {generateChangesetsFromAnalysis} from '../src/run-generation'
import {mockedFileSystem, mockedGitHubActions} from './setup'

// Only the workspace analyzer is mocked: the real generator and writer run, so assertions read the
// bump type that reaches the changeset file, not an intermediate value.
const mocks = vi.hoisted(() => ({
  analyzeMultiPackageUpdate: vi.fn(),
}))

vi.mock('../src/multi-package-analyzer', () => ({
  analyzeMultiPackageUpdate: mocks.analyzeMultiPackageUpdate,
}))

const config: Config = {
  updateTypes: {
    docker: {changesetType: 'patch', filePatterns: []},
    'github-actions': {changesetType: 'patch', filePatterns: []},
    npm: {changesetType: 'patch', filePatterns: []},
  },
  defaultChangesetType: 'patch',
  emoji: false,
  sort: false,
  targetPackage: '@consumer/root',
}

function body(update: 'major' | 'minor' | 'patch', change: string, security = false): string {
  return `This PR contains the following updates:

| Package | Type | Update | Change |
|---|---|---|---|
| [minimatch](https://github.com/isaacs/minimatch) | npm | ${update} | \`${change.replace(' -> ', '` -> `')}\` |

${security ? '### Security\n\nThis update contains an important security fix.\n' : ''}---
`
}

function workspacePackage(name: string, version: string | undefined): WorkspacePackage {
  return {
    name,
    path: `packages/${name.replace(/^@[^/]+\//u, '')}`,
    packageJsonPath: `/workspace/packages/${name.replace(/^@[^/]+\//u, '')}/package.json`,
    ...(version == null ? {} : {version}),
    dependencies: {},
    devDependencies: {},
    peerDependencies: {},
    optionalDependencies: {},
    private: false,
    workspaceMember: true,
  }
}

function mockAnalysis(
  packages: WorkspacePackage[],
  affected: string[],
  separateChangesets = false,
): void {
  mocks.analyzeMultiPackageUpdate.mockResolvedValue({
    workspacePackages: packages,
    packageRelationships: [],
    affectedPackages: affected,
    impactAnalysis: {
      directlyAffected: affected,
      indirectlyAffected: [],
      riskLevel: 'low' as const,
      changesetStrategy: separateChangesets ? ('multiple' as const) : ('single' as const),
    },
    recommendations: {createSeparateChangesets: separateChangesets},
  })
}

function prContext(overrides: Partial<RenovatePRContext> = {}): RenovatePRContext {
  return {
    dependencies: [],
    isRenovateBot: true,
    branchName: 'renovate/minimatch-11.x',
    prTitle: 'Update dependency minimatch',
    prBody: '',
    commitMessages: ['fix(deps): update dependency minimatch'],
    isGroupedUpdate: false,
    isSecurityUpdate: false,
    updateType: 'major',
    manager: 'npm',
    files: [],
    ...overrides,
  }
}

async function run(
  prBody: string,
  options: {targetPackage?: string | undefined; commitMessage?: string} = {},
) {
  const context = prContext({
    prBody,
    commitMessages: [options.commitMessage ?? 'fix(deps): update dependency minimatch'],
  })
  return generateChangesetsFromAnalysis({
    config: {
      ...config,
      targetPackage: 'targetPackage' in options ? options.targetPackage : config.targetPackage,
    },
    owner: 'owner',
    repo: 'repo',
    prNumber: 1,
    prTitle: 'Update dependency minimatch',
    prContext: context,
    prBody,
    workingDirectory: '/workspace',
    changedFiles: ['package.json'],
    enhancedDependencies: [],
    impactAssessment: {} as never,
    categorizationResult: {} as never,
    updateType: 'npm',
    changesetType: 'patch',
  })
}

/** Release lines (`'name': type`) of every changeset file that was written. */
function writtenReleases(): Record<string, string> {
  const releases: Record<string, string> = {}
  for (const [file, content] of mockedFileSystem.writeFile.mock.calls as [string, string][]) {
    if (!file.includes('.changeset/') || typeof content !== 'string') continue
    for (const match of content.matchAll(/^'([^']+)': (patch|minor|major)$/gmu)) {
      const [, name, type] = match
      if (name != null && type != null) releases[name] = type
    }
  }
  return releases
}

describe('0.x major bump cap', () => {
  beforeEach(() => {
    mocks.analyzeMultiPackageUpdate.mockReset()
    mockedGitHubActions.exec.getExecOutput.mockResolvedValue({stdout: 'abc1234\n'})
    mockedFileSystem.access.mockRejectedValue(Object.assign(new Error('missing'), {code: 'ENOENT'}))
  })

  describe('single-release fallback path', () => {
    it('writes minor for a major dependency update when the target is 0.x', async () => {
      mockAnalysis([workspacePackage('@consumer/root', '0.3.2')], [])

      const result = await run(body('major', '10.0.0 -> 11.0.0'))

      expect(result?.releases).toEqual([{name: '@consumer/root', type: 'minor'}])
      expect(writtenReleases()).toEqual({'@consumer/root': 'minor'})
    })

    it('keeps major when the target is 1.x or later', async () => {
      mockAnalysis([workspacePackage('@consumer/root', '1.0.0')], [])

      const result = await run(body('major', '10.0.0 -> 11.0.0'))

      expect(result?.releases).toEqual([{name: '@consumer/root', type: 'major'}])
      expect(writtenReleases()).toEqual({'@consumer/root': 'major'})
    })

    it.each([
      ['minor', '10.1.0 -> 10.2.0'],
      ['patch', '10.1.0 -> 10.1.1'],
    ] as const)('leaves a %s update on a 0.x target unchanged', async (type, change) => {
      mockAnalysis([workspacePackage('@consumer/root', '0.3.2')], [])

      const result = await run(body(type, change))

      expect(result?.releases).toEqual([{name: '@consumer/root', type}])
      expect(writtenReleases()).toEqual({'@consumer/root': type})
    })

    it('applies the cap to a security major update', async () => {
      mockAnalysis([workspacePackage('@consumer/root', '0.3.2')], [])

      const result = await run(body('major', '10.0.0 -> 11.0.0', true), {
        commitMessage: 'fix(deps): update dependency minimatch [SECURITY]',
      })

      expect(result?.releases).toEqual([{name: '@consumer/root', type: 'minor'}])
      expect(writtenReleases()).toEqual({'@consumer/root': 'minor'})
    })

    it('leaves major unchanged when the target version is not a readable version', async () => {
      mockAnalysis([workspacePackage('@consumer/root', 'workspace:*')], [])

      const result = await run(body('major', '10.0.0 -> 11.0.0'))

      expect(result?.releases).toEqual([{name: '@consumer/root', type: 'major'}])
      expect(writtenReleases()).toEqual({'@consumer/root': 'major'})
    })

    it('leaves major unchanged when the target is not a discovered workspace package', async () => {
      mockAnalysis([workspacePackage('@consumer/root', '0.3.2')], [])

      const result = await run(body('major', '10.0.0 -> 11.0.0'), {
        targetPackage: '@consumer/ghost',
      })

      expect(result?.releases).toEqual([{name: '@consumer/ghost', type: 'major'}])
    })
  })

  describe('multi-package path', () => {
    it.each([false, true])(
      'caps per target in a mixed 0.x and 1.x workspace (separate changesets: %s)',
      async separate => {
        mockAnalysis(
          [
            workspacePackage('@consumer/zero', '0.9.0'),
            workspacePackage('@consumer/stable', '2.1.0'),
          ],
          ['@consumer/zero', '@consumer/stable'],
          separate,
        )

        const result = await run(body('major', '10.0.0 -> 11.0.0'), {targetPackage: undefined})

        expect(writtenReleases()).toEqual({
          '@consumer/zero': 'minor',
          '@consumer/stable': 'major',
        })
        expect(result?.releases.map(release => release.type)).toContain('minor')
      },
    )

    it('leaves the bump unchanged for a target whose version cannot be read', async () => {
      mockAnalysis(
        [
          workspacePackage('@consumer/zero', '0.9.0'),
          workspacePackage('@consumer/unknown', 'workspace:*'),
        ],
        ['@consumer/zero', '@consumer/unknown'],
      )

      await run(body('major', '10.0.0 -> 11.0.0'), {targetPackage: undefined})

      expect(writtenReleases()).toEqual({
        '@consumer/zero': 'minor',
        '@consumer/unknown': 'major',
      })
    })

    it('leaves minor and patch updates unchanged on 0.x targets', async () => {
      mockAnalysis(
        [
          workspacePackage('@consumer/zero', '0.9.0'),
          workspacePackage('@consumer/stable', '2.1.0'),
        ],
        ['@consumer/zero', '@consumer/stable'],
      )

      await run(body('minor', '10.1.0 -> 10.2.0'), {targetPackage: undefined})

      expect(writtenReleases()).toEqual({
        '@consumer/zero': 'minor',
        '@consumer/stable': 'minor',
      })
    })
  })
})
