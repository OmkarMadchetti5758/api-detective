export const METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const

export type StatusFilter = 'all' | '2xx' | '3xx' | '4xx' | '5xx' | 'failed'

export interface Filters {
  methods: string[] // empty = all methods
  status: StatusFilter
  search: string
}

export const DEFAULT_FILTERS: Filters = { methods: [], status: 'all', search: '' }

export function isFiltering(f: Filters): boolean {
  return f.methods.length > 0 || f.status !== 'all' || f.search.trim() !== ''
}

function matchesStatus(status: number, filter: StatusFilter): boolean {
  switch (filter) {
    case '2xx': return status >= 200 && status < 300
    case '3xx': return status >= 300 && status < 400
    case '4xx': return status >= 400 && status < 500
    case '5xx': return status >= 500
    case 'failed': return status === 0 || status >= 400
    default: return true
  }
}

export function filterRequests<T extends { method: string; status: number; url: string }>(
  list: T[],
  f: Filters,
): T[] {
  if (!isFiltering(f)) return list
  const q = f.search.trim().toLowerCase()
  return list.filter(
    (r) =>
      (f.methods.length === 0 || f.methods.includes(r.method.toUpperCase())) &&
      matchesStatus(r.status, f.status) &&
      (q === '' || r.url.toLowerCase().includes(q)),
  )
}