import { describe, expect, it } from 'vitest'
import { MAX_DIFFS, compareJson, diffHeaders } from './diff'

describe('compareJson', () => {
  it('finds nothing in identical values', () => {
    expect(compareJson({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }).entries).toEqual([])
  })

  it('finds added and removed keys', () => {
    const r = compareJson({ a: 1, gone: true }, { a: 1, extra: 2 })
    expect(r.entries).toContainEqual({ path: '$.extra', type: 'added', after: 2 })
    expect(r.entries).toContainEqual({ path: '$.gone', type: 'removed', before: true })
    expect(r.counts).toEqual({ added: 1, removed: 1, changed: 0 })
  })

  it('finds nested changes with the full path', () => {
    const r = compareJson({ user: { name: 'a' } }, { user: { name: 'b' } })
    expect(r.entries).toEqual([{ path: '$.user.name', type: 'changed', before: 'a', after: 'b' }])
  })

  it('treats a type change as a change', () => {
    expect(compareJson({ a: 1 }, { a: '1' }).counts.changed).toBe(1)
    expect(compareJson({ a: [] }, { a: {} }).counts.changed).toBe(1)
  })

  it('compares arrays by index', () => {
    expect(compareJson([1, 2], [1, 2, 3]).entries).toEqual([{ path: '$[2]', type: 'added', after: 3 }])
    expect(compareJson([1, 2, 3], [1]).counts.removed).toBe(2)
  })

  it('quotes keys with special characters', () => {
    const r = compareJson({ 'a-b': 1 }, { 'a-b': 2 })
    expect(r.entries[0].path).toBe('$["a-b"]')
  })

  it('handles null and top-level primitives', () => {
    expect(compareJson(null, { a: 1 }).counts.changed).toBe(1)
    expect(compareJson(1, 1).entries).toEqual([])
  })

  it('stops at the limit and says so', () => {
    const a: Record<string, number> = {}
    const b: Record<string, number> = {}
    for (let i = 0; i < MAX_DIFFS + 100; i++) {
      a[`k${i}`] = 1
      b[`k${i}`] = 2
    }
    const r = compareJson(a, b)
    expect(r.entries).toHaveLength(MAX_DIFFS)
    expect(r.truncated).toBe(true)
  })
})

describe('diffHeaders', () => {
  it('ignores case and reports differences', () => {
    const r = diffHeaders(
      [{ name: 'Content-Type', value: 'a' }, { name: 'X-Old', value: '1' }],
      [{ name: 'content-type', value: 'b' }, { name: 'X-New', value: '2' }],
    )
    expect(r).toContainEqual({ path: 'content-type', type: 'changed', before: 'a', after: 'b' })
    expect(r).toContainEqual({ path: 'x-old', type: 'removed', before: '1' })
    expect(r).toContainEqual({ path: 'x-new', type: 'added', after: '2' })
  })
})