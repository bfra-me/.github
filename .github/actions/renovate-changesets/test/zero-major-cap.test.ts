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

describe('createZeroMajorCap with duplicate package names', () => {
  const member = {name: 'dup', version: '0.3.2', workspaceMember: true}
  const nonMember = {name: 'dup', version: '2.0.0', workspaceMember: false}

  it.each([
    ['member first', [member, nonMember]],
    ['non-member first', [nonMember, member]],
  ])('uses the workspace member version (%s)', (_label, packages) => {
    expect(createZeroMajorCap(packages)('dup', 'major')).toBe('minor')
  })

  it.each([
    [
      'member first',
      [
        {...member, version: '2.0.0'},
        {...nonMember, version: '0.3.2'},
      ],
    ],
    [
      'non-member first',
      [
        {...nonMember, version: '0.3.2'},
        {...member, version: '2.0.0'},
      ],
    ],
  ])('does not cap on a non-member 0.x copy of a 1.x member (%s)', (_label, packages) => {
    expect(createZeroMajorCap(packages)('dup', 'major')).toBe('major')
  })

  it('falls back to a non-member when no member has that name, like the target lookup', () => {
    expect(createZeroMajorCap([{...nonMember, version: '0.3.2'}])('dup', 'major')).toBe('minor')
  })

  it('keeps the first entry among several non-members, like the target lookup', () => {
    const cap = createZeroMajorCap([
      {...nonMember, version: '0.3.2'},
      {...nonMember, version: '2.0.0'},
    ])
    expect(cap('dup', 'major')).toBe('minor')
  })

  it('treats a missing workspaceMember flag as a member', () => {
    const cap = createZeroMajorCap([{name: 'dup', version: '0.3.2'}, nonMember])
    expect(cap('dup', 'major')).toBe('minor')
  })
})
