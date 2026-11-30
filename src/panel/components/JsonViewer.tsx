import { memo, useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import CopyButton from './CopyButton'

// Arrays/objects with more children than this load in pages.
const PAGE_SIZE = 100

function isContainer(v: unknown): v is object {
  return v !== null && typeof v === 'object'
}

function childrenOf(v: object): [string, unknown][] {
  return Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v)
}

function primitiveText(v: unknown): string {
  return typeof v === 'string' ? v : String(v)
}

// Walks the tree once per search. Collects the paths that must be open
// so every match is visible, and counts the matches.
function runSearch(
  value: unknown,
  key: string | null,
  path: string,
  q: string,
  open: Set<string>,
  counter: { n: number },
): boolean {
  let matched = false
  if (key !== null && key.toLowerCase().includes(q)) {
    matched = true
    counter.n++
  }
  if (!isContainer(value)) {
    if (primitiveText(value).toLowerCase().includes(q)) {
      matched = true
      counter.n++
    }
    return matched
  }
  let childMatched = false
  for (const [k, v] of childrenOf(value)) {
    // No short-circuit: every child must be visited to collect all matches.
    if (runSearch(v, k, `${path}/${k}`, q, open, counter)) childMatched = true
  }
  if (childMatched) open.add(path)
  return matched || childMatched
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const lower = text.toLowerCase()
  let idx = lower.indexOf(q)
  if (idx < 0) return <>{text}</>

  const parts: ReactNode[] = []
  let pos = 0
  while (idx >= 0) {
    parts.push(text.slice(pos, idx))
    parts.push(
      <mark key={idx} className="rounded bg-yellow-400/30 text-inherit">
        {text.slice(idx, idx + q.length)}
      </mark>,
    )
    pos = idx + q.length
    idx = lower.indexOf(q, pos)
  }
  parts.push(text.slice(pos))
  return <>{parts}</>
}

function primitiveColor(v: unknown): string {
  if (typeof v === 'string') return 'text-green-300'
  if (typeof v === 'number') return 'text-amber-300'
  if (typeof v === 'boolean') return 'text-purple-300'
  return 'text-gray-500' // null
}

interface NodeProps {
  name: string | null
  value: unknown
  path: string
  depth: number
  query: string
  open: Set<string>
}

const Node = memo(function Node({ name, value, path, depth, query, open }: NodeProps) {
  const [expanded, setExpanded] = useState(depth < 2)
  const [shown, setShown] = useState(PAGE_SIZE)

  const label =
    name !== null ? (
      <>
        <span className="text-sky-300">
          <Highlight text={name} q={query} />
        </span>
        <span className="text-gray-500">: </span>
      </>
    ) : null

  // Primitive value (string, number, boolean, null)
  if (!isContainer(value)) {
    return (
      <div className="group flex items-start gap-1 hover:bg-white/5">
        <span className="w-4 shrink-0" />
        <span className="min-w-0 break-all">
          {label}
          <span className={primitiveColor(value)}>
            {typeof value === 'string' ? '"' : ''}
            <Highlight text={primitiveText(value)} q={query} />
            {typeof value === 'string' ? '"' : ''}
          </span>
        </span>
        <span className="ml-auto shrink-0 pr-1 opacity-0 group-hover:opacity-100">
          <CopyButton getText={() => primitiveText(value)} />
        </span>
      </div>
    )
  }

  // Object or array
  const isArray = Array.isArray(value)
  const kids = childrenOf(value)
  const isOpen = expanded || (query !== '' && open.has(path))
  const summary = isArray ? `[${kids.length}]` : `{${kids.length}}`

  return (
    <div>
      <div className="group flex items-start gap-1 hover:bg-white/5">
        <button
          onClick={() => setExpanded((e) => !e)}
          className="w-4 shrink-0 text-gray-500 hover:text-white"
          aria-label={isOpen ? 'Collapse' : 'Expand'}
        >
          {isOpen ? '▾' : '▸'}
        </button>
        <span className="min-w-0 break-all">
          {label}
          <span className="text-gray-500">{summary}</span>
        </span>
        <span className="ml-auto shrink-0 pr-1 opacity-0 group-hover:opacity-100">
          <CopyButton getText={() => JSON.stringify(value, null, 2)} />
        </span>
      </div>

      {isOpen && (
        <div className="ml-2 border-l border-white/10 pl-2">
          {kids.slice(0, shown).map(([k, v]) => (
            <Node
              key={k}
              name={k}
              value={v}
              path={`${path}/${k}`}
              depth={depth + 1}
              query={query}
              open={open}
            />
          ))}
          {kids.length > shown && (
            <button
              onClick={() => setShown((n) => n + PAGE_SIZE)}
              className="my-1 ml-5 rounded bg-white/10 px-2 py-0.5 text-gray-300 hover:bg-white/20"
            >
              Show more ({kids.length - shown} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  )
})

export default function JsonViewer({ text }: { text: string }) {
  const [input, setInput] = useState('')
  const query = useDeferredValue(input.trim().toLowerCase())

  // Parse once per response, not on every render.
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(text) as unknown }
    } catch {
      return { ok: false as const }
    }
  }, [text])

  const search = useMemo(() => {
    const open = new Set<string>()
    const counter = { n: 0 }
    if (parsed.ok && query) runSearch(parsed.value, null, '', query, open, counter)
    return { open, count: counter.n }
  }, [parsed, query])

  if (!parsed.ok) {
    return <p className="text-xs text-red-400">Could not parse this JSON.</p>
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search keys and values..."
          className="w-64 rounded border border-white/10 bg-black/30 px-2 py-1 text-xs outline-none focus:border-green-500/50"
        />
        {query && <span className="text-xs text-gray-500">{search.count} matches</span>}
        <div className="ml-auto">
          <CopyButton getText={() => JSON.stringify(parsed.value, null, 2)} label="Copy all" />
        </div>
      </div>
      <div className="max-h-[60vh] overflow-auto rounded border border-white/10 bg-black/30 p-2 font-mono text-xs">
        <Node
          name={null}
          value={parsed.value}
          path=""
          depth={0}
          query={query}
          open={search.open}
        />
      </div>
    </div>
  )
}