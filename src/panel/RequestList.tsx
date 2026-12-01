import { memo, useEffect, useMemo, useRef } from 'react'
import type { CapturedRequest } from '../types'
import { analyzeRequest, topSeverity, type Severity } from '../utils/analyzer'
import { filterRequests } from '../utils/filter'
import { statusColor } from '../utils/format'
import { useStore } from './store'

const DOT: Record<Severity, string> = {
  error: 'bg-red-400',
  warning: 'bg-yellow-400',
  info: 'bg-blue-400',
}

// memo: a row only re-renders when its own data or selection changes.
const Row = memo(function Row({
  r,
  selected,
  compareLabel,
  onSelect,
}: {
  r: CapturedRequest
  selected: boolean
  compareLabel: string | null
  onSelect: (id: string) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const severity = useMemo(() => topSeverity(analyzeRequest(r)), [r])

  // Keep the selected row visible when navigating with the keyboard.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <button
      ref={ref}
      onClick={() => onSelect(r.id)}
      className={`block w-full border-b border-white/5 px-3 py-1.5 text-left hover:bg-white/5 ${
        selected ? 'bg-white/10' : ''
      }`}
    >
      <div className="flex items-center gap-2 font-mono text-xs">
        {compareLabel && (
          <span className="rounded bg-green-500/20 px-1.5 font-semibold text-green-300">
            {compareLabel}
          </span>
        )}
        <span className="w-12 text-gray-400">{r.method}</span>
        <span className={`w-8 ${statusColor(r.status)}`}>{r.status}</span>
        {severity && (
          <span className={`h-2 w-2 rounded-full ${DOT[severity]}`} title={`Has ${severity} findings`} />
        )}
        <span className="ml-auto text-gray-500">{r.time} ms</span>
      </div>
      <div className="truncate text-xs" title={r.url}>
        {r.path}
      </div>
      <div className="truncate text-[11px] text-gray-500">{r.host}</div>
    </button>
  )
})

export default function RequestList() {
  const requests = useStore((s) => s.requests)
  const filters = useStore((s) => s.filters)
  const selectedId = useStore((s) => s.selectedId)
  const select = useStore((s) => s.select)
  const recording = useStore((s) => s.recording)
  const compareMode = useStore((s) => s.compareMode)
  const compareIds = useStore((s) => s.compareIds)
  const toggleCompareId = useStore((s) => s.toggleCompareId)

  const visible = useMemo(() => filterRequests(requests, filters), [requests, filters])

  if (requests.length === 0) {
    return (
      <div className="space-y-2 p-4 text-xs text-gray-500">
        <p className="text-sm text-gray-300">{recording ? 'Waiting for requests...' : 'Recording is paused.'}</p>
        <p>Reload the inspected page while DevTools is open to capture its requests.</p>
        <p>Tip: use the arrow keys to move through the list.</p>
      </div>
    )
  }
  if (visible.length === 0) {
    return <p className="p-4 text-xs text-gray-500">No requests match your filters.</p>
  }

  // In compare mode a click picks A/B. Otherwise it opens the details.
  const onSelect = compareMode ? toggleCompareId : select

  return (
    <>
      {visible.map((r) => {
        const index = compareIds.indexOf(r.id)
        const label = compareMode && index >= 0 ? (index === 0 ? 'A' : 'B') : null
        const selected = compareMode ? label !== null : r.id === selectedId
        return (
          <Row key={r.id} r={r} selected={selected} compareLabel={label} onSelect={onSelect} />
        )
      })}
    </>
  )
}