import { useEffect, useMemo, useState } from 'react'
import { buildDocs, groupEndpoints, isApiRequest } from '../utils/docs'
import { downloadFile, exportFilename } from '../utils/export'
import { filterRequests } from '../utils/filter'
import { loadResponseBody } from '../utils/parser'
import CopyButton from './components/CopyButton'
import { useStore } from './store'

// Only these response types are worth reading for examples.
const READABLE = /json|xml|text\/plain/i
const MAX_BODY_LOADS = 300

export default function DocsDialog({ onClose }: { onClose: () => void }) {
  const requests = useStore((s) => s.requests)
  const filters = useStore((s) => s.filters)
  const [apiOnly, setApiOnly] = useState(true)
  const [loading, setLoading] = useState(false)

  // Document what the user currently sees (respects the filters).
  const selected = useMemo(() => {
    const visible = filterRequests(requests, filters)
    return apiOnly ? visible.filter(isApiRequest) : visible
  }, [requests, filters, apiOnly])

  const markdown = useMemo(() => buildDocs(selected), [selected])
  const endpointCount = useMemo(() => groupEndpoints(selected).length, [selected])

  // Read response bodies that haven't been read yet, so examples appear.
  useEffect(() => {
    let cancelled = false
    const { requests, filters, setBody } = useStore.getState()
    const todo = filterRequests(requests, filters)
      .filter((r) => (!apiOnly || isApiRequest(r)) && r.body.status === 'idle' && READABLE.test(r.responseMimeType))
      .slice(0, MAX_BODY_LOADS)
    if (todo.length === 0) return

    setLoading(true)
    Promise.all(
      todo.map(async (r) => {
        const body = await loadResponseBody(r.id)
        if (!cancelled) setBody(r.id, body)
      }),
    ).finally(() => {
      if (!cancelled) setLoading(false)
    })

    return () => {
      cancelled = true
      setLoading(false)
    }
  }, [apiOnly])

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

  function download() {
    downloadFile(exportFilename('md'), markdown, 'text/markdown')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="API documentation"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] w-full max-w-4xl flex-col rounded-lg border border-white/10 bg-[#0b0f14] shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-3 text-xs">
          <span className="text-sm font-semibold">API documentation</span>
          <label className="flex cursor-pointer items-center gap-1.5 text-gray-300">
            <input
              type="checkbox"
              checked={apiOnly}
              onChange={(e) => setApiOnly(e.target.checked)}
              className="accent-green-500"
            />
            Only API calls
          </label>
          <span className="text-gray-500">
            {endpointCount} endpoints from {selected.length} requests
          </span>
          {loading && <span className="text-amber-400">Reading response bodies...</span>}

          <div className="ml-auto flex items-center gap-2">
            <CopyButton text={markdown} label="Copy Markdown" />
            <button
              onClick={download}
              disabled={selected.length === 0}
              className="rounded bg-green-500/20 px-3 py-1 text-green-300 hover:bg-green-500/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Download .md
            </button>
            <button onClick={onClose} className="rounded bg-white/10 px-3 py-1 hover:bg-white/20">
              Close
            </button>
          </div>
        </div>

        {/* Preview */}
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {selected.length === 0 ? (
            <p className="text-xs text-gray-500">
              No API requests to document. Capture some requests, or turn off "Only API calls".
            </p>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-mono text-xs text-gray-200">{markdown}</pre>
          )}
        </div>

        <p className="border-t border-white/10 px-3 py-2 text-[11px] text-gray-500">
          Built from your current filters. Secrets are redacted. Review the document before sharing it.
        </p>
      </div>
    </div>
  )
}