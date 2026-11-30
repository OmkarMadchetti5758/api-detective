import { useState } from 'react'
import type { CapturedRequest } from '../../types'
import CodeBlock from '../components/CodeBlock'
import JsonViewer from '../components/JsonViewer'

export default function ResponseTab({ request: r }: { request: CapturedRequest }) {
  const [view, setView] = useState<'tree' | 'raw'>('tree')
  const body = r.body

  if (body.status === 'idle' || body.status === 'loading') {
    return <p className="text-xs text-gray-500">Loading response body...</p>
  }

  if (body.status === 'unavailable') {
    return (
      <div className="rounded border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs text-yellow-300">
        {body.reason}
      </div>
    )
  }

  // A cut-off JSON body is no longer valid JSON, so the tree can't be used.
  const canTree = body.isJson && !body.truncated
  const showTree = canTree && view === 'tree'

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <span>
          {body.isJson ? 'Valid JSON' : 'Plain text'}
          {r.responseMimeType && ` - ${r.responseMimeType}`}
        </span>
        {canTree && (
          <div className="ml-auto flex gap-1">
            {(['tree', 'raw'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded px-2 py-0.5 ${
                  view === v ? 'bg-white/20 text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {v === 'tree' ? 'Tree' : 'Raw'}
              </button>
            ))}
          </div>
        )}
      </div>

      {body.truncated && (
        <p className="text-xs text-amber-400">
          Response was larger than 1 MB, so only the start is shown (tree view unavailable).
        </p>
      )}

      {showTree ? <JsonViewer text={body.text} /> : <CodeBlock text={body.text} />}
    </div>
  )
}