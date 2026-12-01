import type { CapturedRequest, Timings } from '../types'
import { SLOW_MS } from './analyzer'
import { groupEndpoints } from './docs'

// ---------- Settings ----------

export const TOP_N = 5 // list length for most sections
export const TOP_HOSTS = 6
export const MIN_COMPRESS_BYTES = 10_000 // smaller responses aren't worth compressing

// Text-like types that compress well.
const COMPRESSIBLE = /json|xml|text\/|javascript|svg/i

// ---------- Where did the time go? ----------

export type Phase = keyof Timings

const PHASES: Phase[] = ['blocked', 'dns', 'connect', 'ssl', 'send', 'wait', 'receive']

export const PHASE_INFO: Record<Phase, { label: string; hint: string }> = {
  blocked: { label: 'Blocked', hint: 'Mostly queued in the browser before it could start' },
  dns: { label: 'DNS lookup', hint: 'Mostly looking up the server address (DNS)' },
  connect: { label: 'Connecting', hint: 'Mostly opening the connection' },
  ssl: { label: 'SSL', hint: 'Mostly the TLS (HTTPS) handshake' },
  send: { label: 'Sending', hint: 'Mostly sending the request' },
  wait: { label: 'Waiting (server)', hint: 'Mostly waiting for the server to respond' },
  receive: { label: 'Downloading', hint: 'Mostly downloading the response' },
}

export interface PhaseShare {
  phase: Phase
  label: string
  hint: string
  ms: number
  percent: number
}

// Finds the phase that took the largest share of a request's time.
// Chrome uses -1 for "not applicable", and counts SSL time inside "connect"
// (the HAR format does this), so SSL is subtracted from connect.
export function dominantPhase(t: Timings): PhaseShare | null {
  const value = (n: number) => (n > 0 ? n : 0)
  const ssl = value(t.ssl)
  const parts: Record<Phase, number> = {
    blocked: value(t.blocked),
    dns: value(t.dns),
    connect: Math.max(value(t.connect) - ssl, 0),
    ssl,
    send: value(t.send),
    wait: value(t.wait),
    receive: value(t.receive),
  }

  const total = PHASES.reduce((sum, p) => sum + parts[p], 0)
  if (total <= 0) return null

  let best: Phase = 'blocked'
  for (const p of PHASES) if (parts[p] > parts[best]) best = p

  return {
    phase: best,
    ...PHASE_INFO[best],
    ms: Math.round(parts[best]),
    percent: Math.round((parts[best] / total) * 100),
  }
}

// ---------- Helpers ----------

const ms = (r: CapturedRequest) => Math.max(r.time, 0)
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const isFailed = (r: CapturedRequest) => r.status === 0 || r.status >= 400

// Nearest-rank percentile of an already sorted list.
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return Math.round(sorted[index])
}

function hasCompression(r: CapturedRequest): boolean {
  return r.responseHeaders.some((h) => {
    if (h.name.toLowerCase() !== 'content-encoding') return false
    const v = h.value.trim().toLowerCase()
    return v !== '' && v !== 'identity'
  })
}

// A successful, large, text-like response sent without gzip/brotli.
function isUncompressed(r: CapturedRequest): boolean {
  return (
    r.status >= 200 &&
    r.status < 300 &&
    r.status !== 204 &&
    r.responseSize >= MIN_COMPRESS_BYTES &&
    COMPRESSIBLE.test(r.responseMimeType) &&
    !hasCompression(r)
  )
}

// ---------- Result ----------

export interface SlowItem {
  request: CapturedRequest
  phase: PhaseShare | null
}

export interface EndpointStat {
  key: string
  method: string
  path: string
  count: number
  avgMs: number
  maxMs: number
}

export interface RepeatedGroup {
  first: CapturedRequest
  count: number
  extraMs: number // time spent on every call after the first
}

export interface HostStat {
  host: string
  count: number
  bytes: number
  medianMs: number
  failed: number
}

export interface Insights {
  total: number
  failed: number
  slowCount: number
  totalBytes: number
  medianMs: number
  p95Ms: number
  slowest: SlowItem[]
  slowestEndpoints: EndpointStat[]
  largest: CapturedRequest[]
  repeated: RepeatedGroup[]
  repeatedTotal: number
  uncompressed: CapturedRequest[] // largest first, already limited to TOP_N
  uncompressedCount: number
  uncompressedBytes: number
  hosts: HostStat[]
}

export function computeInsights(requests: CapturedRequest[]): Insights {
  const times = requests.map(ms).sort((a, b) => a - b)

  const slowest: SlowItem[] = requests
    .filter((r) => ms(r) > 0)
    .sort((a, b) => ms(b) - ms(a))
    .slice(0, TOP_N)
    .map((request) => ({ request, phase: dominantPhase(request.timings) }))

  const largest = requests
    .filter((r) => r.responseSize > 0)
    .sort((a, b) => b.responseSize - a.responseSize)
    .slice(0, TOP_N)

  // Endpoints called at least twice, slowest on average first.
  const slowestEndpoints: EndpointStat[] = groupEndpoints(requests)
    .filter((e) => e.requests.length >= 2)
    .map((e) => {
      const t = e.requests.map(ms)
      return {
        key: e.key,
        method: e.method,
        path: `${e.origin}${e.path}`,
        count: t.length,
        avgMs: Math.round(sum(t) / t.length),
        maxMs: Math.max(...t),
      }
    })
    .sort((a, b) => b.avgMs - a.avgMs)
    .slice(0, TOP_N)

  // Same GET URL requested more than once.
  const byUrl = new Map<string, CapturedRequest[]>()
  for (const r of requests) {
    if (r.method.toUpperCase() !== 'GET') continue
    const list = byUrl.get(r.url)
    if (list) list.push(r)
    else byUrl.set(r.url, [r])
  }
  const repeatedAll: RepeatedGroup[] = [...byUrl.values()]
    .filter((list) => list.length >= 2)
    .map((list) => ({
      first: list[0],
      count: list.length,
      extraMs: sum(list.slice(1).map(ms)),
    }))
    .sort((a, b) => b.count - a.count || b.extraMs - a.extraMs)

  const uncompressedAll = requests
    .filter(isUncompressed)
    .sort((a, b) => b.responseSize - a.responseSize)

  const hostMap = new Map<string, { count: number; bytes: number; times: number[]; failed: number }>()
  for (const r of requests) {
    const host = r.host || 'unknown host'
    const h = hostMap.get(host) ?? { count: 0, bytes: 0, times: [], failed: 0 }
    h.count++
    h.bytes += r.responseSize
    h.times.push(ms(r))
    if (isFailed(r)) h.failed++
    hostMap.set(host, h)
  }
  const hosts: HostStat[] = [...hostMap.entries()]
    .map(([host, h]) => ({
      host,
      count: h.count,
      bytes: h.bytes,
      medianMs: percentile(h.times.sort((a, b) => a - b), 0.5),
      failed: h.failed,
    }))
    .sort((a, b) => b.count - a.count || a.host.localeCompare(b.host))
    .slice(0, TOP_HOSTS)

  return {
    total: requests.length,
    failed: requests.filter(isFailed).length,
    slowCount: requests.filter((r) => ms(r) >= SLOW_MS).length,
    totalBytes: sum(requests.map((r) => r.responseSize)),
    medianMs: percentile(times, 0.5),
    p95Ms: percentile(times, 0.95),
    slowest,
    slowestEndpoints,
    largest,
    repeated: repeatedAll.slice(0, TOP_N),
    repeatedTotal: repeatedAll.length,
    uncompressed: uncompressedAll.slice(0, TOP_N),
    uncompressedCount: uncompressedAll.length,
    uncompressedBytes: sum(uncompressedAll.map((r) => r.responseSize)),
    hosts,
  }
}