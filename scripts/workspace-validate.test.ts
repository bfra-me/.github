import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {WorkspaceValidator} from './workspace-validate'

const STRICT_WARNING = 'TypeScript strict mode should be enabled'

describe('WorkspaceValidator TypeScript config checks', () => {
  let root: string

  const writeJson = (path: string, value: unknown) =>
    writeFileSync(join(root, path), JSON.stringify(value))

  const warningsFor = async (tsconfig: Record<string, unknown>) => {
    writeJson('packages/app/tsconfig.json', tsconfig)
    const report = await new WorkspaceValidator(root).analyze()
    const app = report.packages.find(result => result.package.packageJson.name === 'app')
    return app?.warnings.map(warning => warning.message)
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'workspace-validate-'))
    mkdirSync(join(root, 'packages/app'), {recursive: true})
    writeFileSync(join(root, 'pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n")
    writeJson('package.json', {name: 'fixture', version: '1.0.0', private: true})
    writeJson('packages/app/package.json', {name: 'app', version: '1.0.0', private: true})
    writeJson('tsconfig.base.json', {compilerOptions: {strict: true}})
  })

  afterEach(() => {
    rmSync(root, {recursive: true, force: true})
  })

  it('accepts strict mode inherited through extends', async () => {
    const warnings = await warningsFor({extends: '../../tsconfig.base.json'})

    expect(warnings).not.toContain(STRICT_WARNING)
  })

  it('warns when a package turns inherited strict mode off', async () => {
    const warnings = await warningsFor({
      extends: '../../tsconfig.base.json',
      compilerOptions: {strict: false},
    })

    expect(warnings).toContain(STRICT_WARNING)
  })

  it('warns when nothing in the extends chain enables strict mode', async () => {
    writeJson('tsconfig.base.json', {compilerOptions: {}})

    const warnings = await warningsFor({extends: '../../tsconfig.base.json'})

    expect(warnings).toContain(STRICT_WARNING)
  })

  it('reports a config whose base cannot be resolved as invalid', async () => {
    const warnings = await warningsFor({extends: './missing.json'})

    expect(warnings).toContain('Invalid TypeScript configuration')
  })
})
