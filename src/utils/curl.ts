import type { CapturedRequest } from '../types'

// Headers curl sets itself, plus HTTP/2 pseudo-headers (start with ":").
const SKIP = new Set(['host', 'content-length', 'connection', 'accept-encoding'])

// Wraps a value in single quotes for bash/zsh, escaping any single quote.
function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export function buildCurl(r: CapturedRequest): string {
  const parts = ['curl', quote(r.url)]

  if (r.method.toUpperCase() !== 'GET') parts.push('-X', r.method.toUpperCase())

  for (const h of r.requestHeaders) {
    const name = h.name.toLowerCase()
    if (name.startsWith(':') || SKIP.has(name)) continue
    parts.push('-H', quote(`${h.name}: ${h.value}`))
  }

  // A cut-off body would be wrong, so only include complete bodies.
  if (r.requestBody && !r.requestBody.truncated) {
    parts.push('--data-raw', quote(r.requestBody.text))
  }

  return parts.join(' \\\n  ')
}