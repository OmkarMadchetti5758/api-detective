import type { Header } from '../types'

export type DiffType = 'added' | 'removed' | 'changed'

export interface DiffEntry {
  path: string
  type: DiffType
  before?: unknown
  after?: unknown
}

export interface DiffResult {
  entries: DiffEntry[]
  truncated: boolean
  counts: Record<DiffType, number>
}

// Stop after this many differences so huge diffs can't freeze the panel.
export const MAX_DIFFS = 500

interface Ctx {
  entries: DiffEntry[]
  truncated: boolean
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

// $.name for simple keys, $["odd-key"] for keys with special characters.
function childPath(path: string, key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`
}

function push(ctx: Ctx, entry: DiffEntry) {
  if (ctx.entries.length >= MAX_DIFFS) {
    ctx.truncated = true
    return
  }
  ctx.entries.push(entry)
}

function walk(a: unknown, b: unknown, path: string, ctx: Ctx) {
  if (ctx.truncated) return
  if (a === b) return

  if (Array.isArray(a) && Array.isArray(b)) {
    const length = Math.max(a.length, b.length)
    for (let i = 0; i < length; i++) {
      const p = `${path}[${i}]`
      if (i >= a.length) push(ctx, { path: p, type: 'added', after: b[i] })
      else if (i >= b.length) push(ctx, { path: p, type: 'removed', before: a[i] })
      else walk(a[i], b[i], p, ctx)
    }
    return
  }

  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) {
      const p = childPath(path, k)
      const inA = Object.prototype.hasOwnProperty.call(a, k)
      const inB = Object.prototype.hasOwnProperty.call(b, k)
      if (!inA) push(ctx, { path: p, type: 'added', after: b[k] })
      else if (!inB) push(ctx, { path: p, type: 'removed', before: a[k] })
      else walk(a[k], b[k], p, ctx)
    }
    return
  }

  // Different primitives, or different types (object vs array vs string...)
  push(ctx, { path, type: 'changed', before: a, after: b })
}

function summarize(ctx: Ctx): DiffResult {
  const counts: Record<DiffType, number> = { added: 0, removed: 0, changed: 0 }
  for (const e of ctx.entries) counts[e.type]++
  return { entries: ctx.entries, truncated: ctx.truncated, counts }
}

// Compares two parsed JSON values.
export function compareJson(a: unknown, b: unknown): DiffResult {
  const ctx: Ctx = { entries: [], truncated: false }
  walk(a, b, '$', ctx)
  return summarize(ctx)
}

// Merges repeated headers (like Set-Cookie) into one value per name.
function headerMap(list: Header[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const { name, value } of list) {
    const key = name.toLowerCase()
    map.set(key, map.has(key) ? `${map.get(key)}, ${value}` : value)
  }
  return map
}

// Compares two header lists. Header names are case-insensitive.
export function diffHeaders(a: Header[], b: Header[]): DiffEntry[] {
  const ma = headerMap(a)
  const mb = headerMap(b)
  const names = [...new Set([...ma.keys(), ...mb.keys()])].sort()
  const out: DiffEntry[] = []
  for (const name of names) {
    const va = ma.get(name)
    const vb = mb.get(name)
    if (va === undefined) out.push({ path: name, type: 'added', after: vb })
    else if (vb === undefined) out.push({ path: name, type: 'removed', before: va })
    else if (va !== vb) out.push({ path: name, type: 'changed', before: va, after: vb })
  }
  return out
}