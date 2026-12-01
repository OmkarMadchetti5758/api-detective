import { useMemo, useRef, useState } from 'react'
import { buildHar, buildJsonExport, downloadFile, exportFilename } from '../utils/export'
import { filterRequests } from '../utils/filter'
import CompareView from './CompareView'
import Resizer from './components/Resizer'
import DocsDialog from './DocsDialog'
import FilterBar from './FilterBar'
import InsightsDialog from './InsightsDialog'
import RequestDetails from './RequestDetails'
import RequestList from './RequestList'
import { useStore } from './store'
import { useKeyboardNav } from './useKeyboardNav'
import { useNetworkCapture } from './useNetworkCapture'
import { useSettingsPersistence } from './useSettingsPersistence'

export default function App() {
  useNetworkCapture()
  useSettingsPersistence()
  useKeyboardNav()

  const bodyRef = useRef<HTMLDivElement>(null)
  const [docsOpen, setDocsOpen] = useState(false)
  const [insightsOpen, setInsightsOpen] = useState(false)

  const requests = useStore((s) => s.requests)
  const filters = useStore((s) => s.filters)
  const recording = useStore((s) => s.recording)
  const sidebarWidth = useStore((s) => s.sidebarWidth)
  const compareMode = useStore((s) => s.compareMode)
  const toggleRecording = useStore((s) => s.toggleRecording)
  const toggleCompareMode = useStore((s) => s.toggleCompareMode)
  const clear = useStore((s) => s.clear)

  // Export what the user currently sees (respects the filters).
  const visible = useMemo(() => filterRequests(requests, filters), [requests, filters])
  const canExport = visible.length > 0

  function exportJson() {
    downloadFile(exportFilename('json'), buildJsonExport(visible), 'application/json')
  }

  function exportHar() {
    downloadFile(exportFilename('har'), buildHar(visible), 'application/json')
  }

  return (
    <div className="flex h-screen flex-col text-sm">
      {/* Toolbar */}
      <div className="flex items-center gap-2 border-b border-white/10 p-2">
        <span className="font-semibold">API Detective</span>
        <button
          onClick={toggleRecording}
          className={`rounded px-3 py-1 ${recording ? 'bg-red-500/20 text-red-400' : 'bg-white/10'}`}
        >
          {recording ? '● Recording' : 'Paused'}
        </button>
        <button onClick={clear} className="rounded bg-white/10 px-3 py-1">
          Clear
        </button>
        <button
          onClick={toggleCompareMode}
          className={`rounded px-3 py-1 ${
            compareMode ? 'bg-green-500/20 text-green-300' : 'bg-white/10 hover:bg-white/20'
          }`}
        >
          {compareMode ? 'Exit compare' : 'Compare'}
        </button>
        <button
          onClick={() => setInsightsOpen(true)}
          disabled={!canExport}
          className="rounded bg-white/10 px-3 py-1 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Insights
        </button>
        <button
          onClick={() => setDocsOpen(true)}
          disabled={!canExport}
          className="rounded bg-white/10 px-3 py-1 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Docs
        </button>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-gray-500">Export ({visible.length})</span>
          <button
            onClick={exportJson}
            disabled={!canExport}
            className="rounded bg-white/10 px-3 py-1 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            JSON
          </button>
          <button
            onClick={exportHar}
            disabled={!canExport}
            className="rounded bg-white/10 px-3 py-1 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            HAR
          </button>
        </div>
      </div>

      <FilterBar />

      {/* Resizable list + details (or comparison) */}
      <div ref={bodyRef} className="flex min-h-0 flex-1">
        <aside style={{ width: `${sidebarWidth}%` }} className="min-w-[200px] shrink-0 overflow-auto">
          <RequestList />
        </aside>
        <Resizer containerRef={bodyRef} />
        <main className="min-w-0 flex-1">{compareMode ? <CompareView /> : <RequestDetails />}</main>
      </div>

      {docsOpen && <DocsDialog onClose={() => setDocsOpen(false)} />}
      {insightsOpen && <InsightsDialog onClose={() => setInsightsOpen(false)} />}
    </div>
  )
}