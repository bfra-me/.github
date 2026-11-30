import {describe, expect, it} from 'vitest'
import {capZeroMajorBump, createZeroMajorCap} from '../src/zero-major-cap'

describe('capZeroMajorBump', () => {
  it.each(['0.0.1', '0.3.2', 'v0.1.0', '0.0.0-beta.1', '0.3.2+build.5'])(
    'turns major into minor for %s',
    version => {
      expect(capZeroMajorBump('major', version)).toBe('minor')
    },
  )

  it.each(['1.0.0', '1.2.3', '10.0.0', 'v2.0.0', '1.0.0-rc.1'])('keeps major for %s', version => {
    expect(capZeroMajorBump('major', version)).toBe('major')
  })

  it.each(['minor', 'patch'] as const)('never changes %s', type => {
    expect(capZeroMajorBump(type, '0.3.2')).toBe(type)
    expect(capZeroMajorBump(type, '1.3.2')).toBe(type)
  })

  it.each([undefined, '', 'workspace:*', 'latest', '^0.3.2', 'x.y.z'])(
    'keeps major when the version %j cannot be read',
    version => {
      expect(capZeroMajorBump('major', version)).toBe('major')
    },
  )
})

describe('createZeroMajorCap', () => {
  const cap = createZeroMajorCap([
    {name: 'zero', version: '0.3.2'},
    {name: 'stable', version: '1.0.0'},
    {name: 'versionless'},
  ])

  it('looks the version up by package name', () => {
    expect(cap('zero', 'major')).toBe('minor')
    expect(cap('stable', 'major')).toBe('major')
  })

  it('leaves unknown and versionless packages unchanged', () => {
    expect(cap('missing', 'major')).toBe('major')
    expect(cap('versionless', 'major')).toBe('major')
  })
})
