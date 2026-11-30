import { useMemo } from 'react'
import { METHODS, filterRequests, isFiltering, type StatusFilter } from '../utils/filter'
import { useStore } from './store'

const STATUS_OPTIONS: [StatusFilter, string][] = [
  ['all', 'All statuses'],
  ['2xx', '2xx Success'],
  ['3xx', '3xx Redirect'],
  ['4xx', '4xx Client error'],
  ['5xx', '5xx Server error'],
  ['failed', 'Failed (0, 4xx, 5xx)'],
]

export default function FilterBar() {
  const requests = useStore((s) => s.requests)
  const filters = useStore((s) => s.filters)
  const setSearch = useStore((s) => s.setSearch)
  const toggleMethod = useStore((s) => s.toggleMethod)
  const setStatusFilter = useStore((s) => s.setStatusFilter)
  const resetFilters = useStore((s) => s.resetFilters)

  const visible = useMemo(() => filterRequests(requests, filters).length, [requests, filters])

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-2 py-1.5 text-xs">
      <input
        value={filters.search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search URL..."
        className="w-48 rounded border border-white/10 bg-black/30 px-2 py-1 outline-none focus:border-green-500/50"
      />

      <div className="flex gap-1">
        {METHODS.map((m) => {
          const active = filters.methods.includes(m)
          return (
            <button
              key={m}
              onClick={() => toggleMethod(m)}
              className={`rounded px-2 py-1 font-mono ${
                active ? 'bg-green-500/20 text-green-300' : 'bg-white/10 text-gray-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          )
        })}
      </div>

      <select
        value={filters.status}
        onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
        className="rounded border border-white/10 bg-[#0b0f14] px-2 py-1"
      >
        {STATUS_OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      {isFiltering(filters) && (
        <button onClick={resetFilters} className="text-gray-400 underline hover:text-white">
          Reset
        </button>
      )}

      <span className="ml-auto text-gray-500">
        {visible} / {requests.length} requests
      </span>
    </div>
  )
}