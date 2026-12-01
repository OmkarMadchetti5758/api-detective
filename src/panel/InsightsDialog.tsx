import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CapturedRequest } from '../types'
import { isApiRequest } from '../utils/docs'
import { filterRequests } from '../utils/filter'
import { formatBytes, statusColor } from '../utils/format'
import { computeInsights } from '../utils/insights'
import { useStore } from './store'

function duration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`
}

function Stat({ label, value, bad = false }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="rounded border border-white/10 bg-black/20 p-3">
      <div className="text-[11px] uppercase text-gray-500">{label}</div>
      <div className={`mt-1 font-mono text-lg ${bad ? 'text-red-400' : ''}`}>{value}</div>
    </div>
  )
}

function Section({
  title,
  note,
  emptyText,
  isEmpty,
  children,
}: {
  title: string
  note?: string
  emptyText: string
  isEmpty: boolean
  children: ReactNode
}) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase text-gray-400">{title}</h3>
      {note && <p className="mb-1 mt-0.5 text-[11px] text-gray-500">{note}</p>}
      {isEmpty ? <p className="mt-1 text-xs text-green-400">{emptyText}</p> : <div className="mt-1">{children}</div>}
    </section>
  )
}

// One clickable request: opens it in the normal details view.
function RequestRow({
  r,
  right,
  sub,
  onOpen,
}: {
  r: CapturedRequest
  right: string
  sub?: string
  onOpen: (id: string) => void
}) {
  return (
    <button
      onClick={() => onOpen(r.id)}
      className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5"
    >
      <div className="flex items-center gap-2 font-mono text-xs">
        <span className="w-12 shrink-0 text-gray-400">{r.method}</span>
        <span className={`w-8 shrink-0 ${statusColor(r.status)}`}>{r.status}</span>
        <span className="min-w-0 flex-1 truncate font-sans" title={r.url}>
          {r.path}
        </span>
        <span className="shrink-0 text-gray-200">{right}</span>
      </div>
      <div className="truncate pl-24 text-[11px] text-gray-500">
        {r.host}
        {sub ? ` - ${sub}` : ''}
      </div>
    </button>
  )
}

export default function InsightsDialog({ onClose }: { onClose: () => void }) {
  const requests = useStore((s) => s.requests)
  const filters = useStore((s) => s.filters)
  const [apiOnly, setApiOnly] = useState(false)

  // Analyse what the user currently sees (respects the filters).
  const selected = useMemo(() => {
    const visible = filterRequests(requests, filters)
    return apiOnly ? visible.filter(isApiRequest) : visible
  }, [requests, filters, apiOnly])

  const insights = useMemo(() => computeInsights(selected), [selected])

  // Esc closes the dialog (and doesn't also clear the list selection).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // Opens a request in the details view (leaving compare mode if it is on).
  function open(id: string) {
    const { compareMode, toggleCompareMode, select } = useStore.getState()
    if (compareMode) toggleCompareMode()
    select(id)
    onClose()
  }

  const i = insights

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Performance insights"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] w-full max-w-4xl flex-col rounded-lg border border-white/10 bg-[#0b0f14] shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-3 text-xs">
          <span className="text-sm font-semibold">Performance insights</span>
          <label className="flex cursor-pointer items-center gap-1.5 text-gray-300">
            <input
              type="checkbox"
              checked={apiOnly}
              onChange={(e) => setApiOnly(e.target.checked)}
              className="accent-green-500"
            />
            Only API calls
          </label>
          <span className="text-gray-500">{selected.length} requests analysed</span>
          <button onClick={onClose} className="ml-auto rounded bg-white/10 px-3 py-1 hover:bg-white/20">
            Close
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-6 overflow-auto p-4">
          {selected.length === 0 ? (
            <p className="text-xs text-gray-500">
              No requests to analyse. Capture some requests, or turn off "Only API calls".
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                <Stat label="Requests" value={String(i.total)} />
                <Stat label="Failed" value={String(i.failed)} bad={i.failed > 0} />
                <Stat label="Slow (1 s+)" value={String(i.slowCount)} bad={i.slowCount > 0} />
                <Stat label="Total size" value={formatBytes(i.totalBytes)} />
                <Stat label="Median time" value={duration(i.medianMs)} />
                <Stat label="95th percentile" value={duration(i.p95Ms)} />
              </div>

              <Section
                title="Slowest requests"
                note="Click one to open it."
                emptyText="No timing data."
                isEmpty={i.slowest.length === 0}
              >
                {i.slowest.map(({ request, phase }) => (
                  <RequestRow
                    key={request.id}
                    r={request}
                    right={duration(request.time)}
                    sub={phase ? `${phase.hint} (${phase.percent}%)` : undefined}
                    onOpen={open}
                  />
                ))}
              </Section>

              <Section
                title="Slowest endpoints (average)"
                note="Endpoints called at least twice. IDs in the path are grouped, like /users/{userId}."
                emptyText="No endpoint was called more than once."
                isEmpty={i.slowestEndpoints.length === 0}
              >
                {i.slowestEndpoints.map((e) => (
                  <div key={e.key} className="px-2 py-1.5">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="w-14 shrink-0 text-gray-400">{e.method}</span>
                      <span className="min-w-0 flex-1 truncate font-sans" title={e.path}>
                        {e.path}
                      </span>
                      <span className="shrink-0 text-gray-200">avg {duration(e.avgMs)}</span>
                    </div>
                    <div className="pl-16 text-[11px] text-gray-500">
                      {e.count} calls, slowest {duration(e.maxMs)}
                    </div>
                  </div>
                ))}
              </Section>

              <Section
                title="Largest responses"
                emptyText="No response sizes recorded."
                isEmpty={i.largest.length === 0}
              >
                {i.largest.map((r) => (
                  <RequestRow key={r.id} r={r} right={formatBytes(r.responseSize)} onOpen={open} />
                ))}
              </Section>

              <Section
                title="Repeated GET requests"
                note="The same URL was fetched more than once. Some repeats are intentional (polling)."
                emptyText="No repeated GET requests."
                isEmpty={i.repeated.length === 0}
              >
                {i.repeated.map((g) => (
                  <RequestRow
                    key={g.first.id}
                    r={g.first}
                    right={`x${g.count}`}
                    sub={`${duration(g.extraMs)} spent on the repeats`}
                    onOpen={open}
                  />
                ))}
                {i.repeatedTotal > i.repeated.length && (
                  <p className="px-2 pt-1 text-[11px] text-gray-500">
                    and {i.repeatedTotal - i.repeated.length} more
                  </p>
                )}
              </Section>

              <Section
                title="Uncompressed text responses"
                note="JSON, JavaScript, HTML and similar files over 10 KB with no gzip or brotli. Enabling compression on the server usually shrinks them a lot."
                emptyText="Every large text response was compressed."
                isEmpty={i.uncompressedCount === 0}
              >
                <p className="px-2 pb-1 text-[11px] text-amber-400">
                  {i.uncompressedCount} responses, {formatBytes(i.uncompressedBytes)} in total
                </p>
                {i.uncompressed.map((r) => (
                  <RequestRow key={r.id} r={r} right={formatBytes(r.responseSize)} onOpen={open} />
                ))}
              </Section>

              <Section title="Hosts" emptyText="No hosts." isEmpty={i.hosts.length === 0}>
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="text-left text-[11px] uppercase text-gray-500">
                      <th className="w-1/2 px-2 py-1 font-normal">Host</th>
                      <th className="px-2 py-1 font-normal">Requests</th>
                      <th className="px-2 py-1 font-normal">Size</th>
                      <th className="px-2 py-1 font-normal">Median</th>
                      <th className="px-2 py-1 font-normal">Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {i.hosts.map((h) => (
                      <tr key={h.host} className="border-t border-white/5">
                        <td className="truncate px-2 py-1 font-mono" title={h.host}>
                          {h.host}
                        </td>
                        <td className="px-2 py-1 font-mono">{h.count}</td>
                        <td className="px-2 py-1 font-mono">{formatBytes(h.bytes)}</td>
                        <td className="px-2 py-1 font-mono">{duration(h.medianMs)}</td>
                        <td className={`px-2 py-1 font-mono ${h.failed > 0 ? 'text-red-400' : ''}`}>
                          {h.failed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            </>
          )}
        </div>

        <p className="border-t border-white/10 px-3 py-2 text-[11px] text-gray-500">
          Built from your current filters. Times come from Chrome. Sizes are the uncompressed sizes of the
          responses.
        </p>
      </div>
    </div>
  )
}