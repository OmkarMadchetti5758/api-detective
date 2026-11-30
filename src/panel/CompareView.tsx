import { useEffect, useMemo } from 'react'
import type { CapturedRequest } from '../types'
import { compareJson, diffHeaders, type DiffEntry, type DiffResult, type DiffType } from '../utils/diff'
import { formatBytes, statusColor } from '../utils/format'
import { loadResponseBody } from '../utils/parser'
import CopyButton from './components/CopyButton'
import { useStore } from './store'

const STYLE: Record<DiffType, { box: string; tag: string; label: string }> = {
  added: { box: 'border-green-500/60 bg-green-500/10', tag: 'text-green-400', label: '+ added' },
  removed: { box: 'border-red-500/60 bg-red-500/10', tag: 'text-red-400', label: '- removed' },
  changed: { box: 'border-yellow-500/60 bg-yellow-500/10', tag: 'text-yellow-400', label: '~ changed' },
}

function preview(v: unknown): string {
  const s = JSON.stringify(v)
  if (s === undefined) return 'undefined'
  return s.length > 160 ? `${s.slice(0, 160)}...` : s
}

// Loads a request's body once, the first time it is needed.
function useEnsureBody(r: CapturedRequest | undefined) {
  const setBody = useStore((s) => s.setBody)
  const id = r?.id
  const status = r?.body.status
  useEffect(() => {
    if (!id || status !== 'idle') return
    setBody(id, { status: 'loading' })
    loadResponseBody(id).then((body) => setBody(id, body))
  }, [id, status, setBody])
}

type BodyCompare =
  | { kind: 'loading' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'truncated' }
  | { kind: 'json'; diff: DiffResult }
  | { kind: 'text'; same: boolean }

function compareBodies(a: CapturedRequest, b: CapturedRequest): BodyCompare {
  const x = a.body
  const y = b.body
  if (x.status === 'idle' || x.status === 'loading' || y.status === 'idle' || y.status === 'loading') {
    return { kind: 'loading' }
  }
  if (x.status === 'unavailable' || y.status === 'unavailable') {
    const who =
      x.status === 'unavailable' && y.status === 'unavailable'
        ? 'Both responses have'
        : x.status === 'unavailable'
          ? 'Request A has'
          : 'Request B has'
    return { kind: 'unavailable', message: `${who} no readable body, so bodies can't be compared.` }
  }
  if (x.truncated || y.truncated) return { kind: 'truncated' }
  if (x.isJson && y.isJson) {
    try {
      return { kind: 'json', diff: compareJson(JSON.parse(x.text), JSON.parse(y.text)) }
    } catch {
      // Fall through to a plain text comparison
    }
  }
  return { kind: 'text', same: x.text === y.text }
}

function Summary({ label, r }: { label: string; r: CapturedRequest }) {
  return (
    <div className="min-w-0 rounded border border-white/10 bg-black/20 p-3 text-xs">
      <div className="mb-1 font-semibold text-green-300">Request {label}</div>
      <div className="flex gap-2 font-mono">
        <span className="text-gray-400">{r.method}</span>
        <span className={statusColor(r.status)}>{r.status}</span>
        <span className="ml-auto text-gray-500">{r.time} ms</span>
      </div>
      <div className="mt-1 truncate" title={r.url}>
        {r.path}
      </div>
      <div className="truncate text-[11px] text-gray-500">{r.host}</div>
    </div>
  )
}

function DiffList({ entries }: { entries: DiffEntry[] }) {
  return (
    <ul className="space-y-1.5">
      {entries.map((e, i) => {
        const s = STYLE[e.type]
        return (
          <li key={`${e.path}-${i}`} className={`rounded border-l-2 p-2 text-xs ${s.box}`}>
            <div className="flex items-start gap-2">
              <span className={`shrink-0 font-semibold ${s.tag}`}>{s.label}</span>
              <span className="break-all font-mono">{e.path}</span>
            </div>
            <div className="mt-1 space-y-0.5 break-all font-mono text-[11px] text-gray-300">
              {e.type !== 'added' && (
                <div>
                  <span className="text-gray-500">A: </span>
                  {preview(e.before)}
                </div>
              )}
              {e.type !== 'removed' && (
                <div>
                  <span className="text-gray-500">B: </span>
                  {preview(e.after)}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function CompareView() {
  const compareIds = useStore((s) => s.compareIds)
  const a = useStore((s) => s.requests.find((r) => r.id === s.compareIds[0]))
  const b = useStore((s) => s.requests.find((r) => r.id === s.compareIds[1]))

  useEnsureBody(a)
  useEnsureBody(b)

  const body = useMemo(() => (a && b ? compareBodies(a, b) : null), [a, b])
  const headerDiff = useMemo(
    () => (a && b ? diffHeaders(a.responseHeaders, b.responseHeaders) : []),
    [a, b],
  )

  if (compareIds.length < 2) {
    return (
      <div className="space-y-2 p-6 text-sm text-gray-400">
        <p className="text-gray-200">Compare mode</p>
        <p>Click two requests in the list. They are marked A and B.</p>
        <p className="text-xs text-gray-500">Picked so far: {compareIds.length} of 2</p>
      </div>
    )
  }

  if (!a || !b || !body) {
    return (
      <p className="p-6 text-sm text-gray-400">
        One of the picked requests is no longer available. Pick two requests again.
      </p>
    )
  }

  const timeDelta = b.time - a.time
  const sizeDelta = b.responseSize - a.responseSize

  return (
    <div className="h-full space-y-5 overflow-auto p-4">
      <div className="grid grid-cols-2 gap-3">
        <Summary label="A" r={a} />
        <Summary label="B" r={b} />
      </div>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">Summary</h3>
        <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-xs">
          <dt className="text-gray-500">Status</dt>
          <dd className="font-mono">
            {a.status === b.status ? `Same (${a.status})` : `${a.status} -> ${b.status}`}
          </dd>
          <dt className="text-gray-500">Time</dt>
          <dd className="font-mono">
            {a.time} ms {'->'} {b.time} ms ({timeDelta >= 0 ? '+' : ''}
            {timeDelta} ms)
          </dd>
          <dt className="text-gray-500">Size</dt>
          <dd className="font-mono">
            {formatBytes(a.responseSize)} {'->'} {formatBytes(b.responseSize)} (
            {sizeDelta >= 0 ? '+' : '-'}
            {formatBytes(Math.abs(sizeDelta))})
          </dd>
        </dl>
      </section>

      <section>
        <div className="mb-2 flex items-center gap-3">
          <h3 className="text-xs font-semibold uppercase text-gray-400">Response body</h3>
          {body.kind === 'json' && body.diff.entries.length > 0 && (
            <>
              <span className="text-xs text-green-400">+{body.diff.counts.added}</span>
              <span className="text-xs text-red-400">-{body.diff.counts.removed}</span>
              <span className="text-xs text-yellow-400">~{body.diff.counts.changed}</span>
              <div className="ml-auto">
                <CopyButton
                  getText={() => JSON.stringify(body.diff.entries, null, 2)}
                  label="Copy diff"
                />
              </div>
            </>
          )}
        </div>

        {body.kind === 'loading' && <p className="text-xs text-gray-500">Loading response bodies...</p>}
        {body.kind === 'unavailable' && (
          <div className="rounded border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs text-yellow-300">
            {body.message}
          </div>
        )}
        {body.kind === 'truncated' && (
          <div className="rounded border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs text-yellow-300">
            One of the bodies is larger than 1 MB and was cut off, so it can't be compared reliably.
          </div>
        )}
        {body.kind === 'text' && (
          <p className={`text-xs ${body.same ? 'text-green-400' : 'text-yellow-300'}`}>
            {body.same ? 'The bodies are identical.' : 'The bodies are different (not JSON, so no detailed diff).'}
          </p>
        )}
        {body.kind === 'json' &&
          (body.diff.entries.length === 0 ? (
            <p className="text-xs text-green-400">The JSON bodies are identical.</p>
          ) : (
            <>
              {body.diff.truncated && (
                <p className="mb-2 text-xs text-amber-400">
                  Showing the first {body.diff.entries.length} differences only.
                </p>
              )}
              <DiffList entries={body.diff.entries} />
            </>
          ))}
        <p className="mt-2 text-[11px] text-gray-500">
          Redacted values count as equal, so hidden secrets never show as differences.
        </p>
      </section>

      <section>
        <details>
          <summary className="cursor-pointer text-xs font-semibold uppercase text-gray-400">
            Response headers ({headerDiff.length} differences)
          </summary>
          <div className="mt-2">
            {headerDiff.length === 0 ? (
              <p className="text-xs text-green-400">The response headers are identical.</p>
            ) : (
              <DiffList entries={headerDiff} />
            )}
          </div>
        </details>
      </section>
    </div>
  )
}