import { useState } from 'react'
import type { CapturedRequest } from '../../types'
import CodeBlock from '../components/CodeBlock'
import JsonViewer from '../components/JsonViewer'
import SchemaView from '../components/SchemaView'

const VIEWS = [
  ['tree', 'Tree'],
  ['raw', 'Raw'],
  ['schema', 'Schema'],
] as const
type View = (typeof VIEWS)[number][0]

export default function ResponseTab({ request: r }: { request: CapturedRequest }) {
  const [view, setView] = useState<View>('tree')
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

  // A cut-off JSON body is no longer valid JSON, so tree and schema can't be used.
  const canParse = body.isJson && !body.truncated

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <span>
          {body.isJson ? 'Valid JSON' : 'Plain text'}
          {r.responseMimeType && ` - ${r.responseMimeType}`}
        </span>
        {canParse && (
          <div className="ml-auto flex gap-1">
            {VIEWS.map(([value, label]) => (
              <button
                key={value}
                onClick={() => setView(value)}
                className={`rounded px-2 py-0.5 ${
                  view === value ? 'bg-white/20 text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {body.truncated && (
        <p className="text-xs text-amber-400">
          Response was larger than 1 MB, so only the start is shown (tree and schema views unavailable).
        </p>
      )}

      {canParse && view === 'tree' && <JsonViewer text={body.text} />}
      {canParse && view === 'schema' && <SchemaView text={body.text} />}
      {(!canParse || view === 'raw') && <CodeBlock text={body.text} />}
    </div>
  )
}