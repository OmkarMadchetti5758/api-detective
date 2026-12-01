import { describe, expect, it } from 'vitest'
import type { CapturedRequest, Timings } from '../types'
import { MIN_COMPRESS_BYTES, computeInsights, dominantPhase } from './insights'

function timings(o: Partial<Timings> = {}): Timings {
  return { blocked: -1, dns: -1, connect: -1, ssl: -1, send: -1, wait: -1, receive: -1, ...o }
}

function make(o: Partial<CapturedRequest> = {}): CapturedRequest {
  return {
    id: Math.random().toString(36).slice(2),
    url: 'https://a.test/x',
    host: 'a.test',
    path: '/x',
    method: 'GET',
    status: 200,
    statusText: 'OK',
    time: 100,
    startedAt: '2026-01-01T00:00:00Z',
    requestHeaders: [],
    responseHeaders: [],
    queryParams: [],
    requestBody: null,
    requestMimeType: '',
    responseMimeType: 'application/json',
    responseSize: 10,
    timings: timings(),
    body: { status: 'idle' },
    ...o,
  }
}

describe('dominantPhase', () => {
  it('picks the phase that took the longest', () => {
    const p = dominantPhase(timings({ wait: 800, receive: 100, send: 100 }))
    expect(p?.phase).toBe('wait')
    expect(p?.percent).toBe(80)
  })

  it('returns null when nothing is known', () => {
    expect(dominantPhase(timings())).toBeNull()
    expect(dominantPhase(timings({ wait: 0 }))).toBeNull()
  })

  it('does not count TLS time twice', () => {
    // connect includes ssl: 100 = 20 (tcp) + 80 (tls)
    const p = dominantPhase(timings({ connect: 100, ssl: 80, wait: 50 }))
    expect(p?.phase).toBe('ssl')
    expect(p?.percent).toBe(53)
  })
})

describe('computeInsights', () => {
  it('handles an empty list', () => {
    const r = computeInsights([])
    expect(r.total).toBe(0)
    expect(r.medianMs).toBe(0)
    expect(r.slowest).toEqual([])
    expect(r.hosts).toEqual([])
  })

  it('computes the summary numbers', () => {
    const r = computeInsights([
      make({ time: 100 }),
      make({ time: 200 }),
      make({ time: 300, status: 500 }),
      make({ time: 400, status: 0 }),
      make({ time: 5000 }),
    ])
    expect(r.total).toBe(5)
    expect(r.failed).toBe(2)
    expect(r.slowCount).toBe(1)
    expect(r.medianMs).toBe(300)
    expect(r.p95Ms).toBe(5000)
    expect(r.totalBytes).toBe(50)
  })

  it('lists the slowest requests first, with the main cause', () => {
    const slow = make({ time: 3000, timings: timings({ wait: 2800, receive: 200 }) })
    const r = computeInsights([make({ time: 50 }), slow, make({ time: 900 })])
    expect(r.slowest[0].request.id).toBe(slow.id)
    expect(r.slowest[0].phase?.phase).toBe('wait')
    expect(r.slowest.map((s) => s.request.time)).toEqual([3000, 900, 50])
  })

  it('lists the largest responses first and skips empty ones', () => {
    const big = make({ responseSize: 9000 })
    const r = computeInsights([make({ responseSize: 0 }), make({ responseSize: 5 }), big])
    expect(r.largest[0].id).toBe(big.id)
    expect(r.largest).toHaveLength(2)
  })

  it('finds repeated GET requests but ignores repeated POSTs', () => {
    const r = computeInsights([
      make({ url: 'https://a.test/x', time: 100 }),
      make({ url: 'https://a.test/x', time: 40 }),
      make({ url: 'https://a.test/x', time: 60 }),
      make({ url: 'https://a.test/y', method: 'POST' }),
      make({ url: 'https://a.test/y', method: 'POST' }),
    ])
    expect(r.repeatedTotal).toBe(1)
    expect(r.repeated[0].count).toBe(3)
    expect(r.repeated[0].extraMs).toBe(100)
  })

  it('flags large text responses sent without compression', () => {
    const plain = make({ responseSize: 50_000 })
    const gzip = make({
      responseSize: 50_000,
      responseHeaders: [{ name: 'Content-Encoding', value: 'gzip' }],
    })
    const small = make({ responseSize: MIN_COMPRESS_BYTES - 1 })
    const image = make({ responseSize: 50_000, responseMimeType: 'image/png' })
    const notModified = make({ responseSize: 50_000, status: 304 })

    const r = computeInsights([plain, gzip, small, image, notModified])
    expect(r.uncompressed.map((x) => x.id)).toEqual([plain.id])
    expect(r.uncompressedCount).toBe(1)
    expect(r.uncompressedBytes).toBe(50_000)
  })

  it('treats "identity" encoding as not compressed', () => {
    const r = computeInsights([
      make({ responseSize: 50_000, responseHeaders: [{ name: 'content-encoding', value: 'identity' }] }),
    ])
    expect(r.uncompressedCount).toBe(1)
  })

  it('ranks endpoints called more than once by average time', () => {
    const r = computeInsights([
      make({ url: 'https://a.test/users/1', path: '/users/1', time: 100 }),
      make({ url: 'https://a.test/users/2', path: '/users/2', time: 300 }),
      make({ url: 'https://a.test/once', path: '/once', time: 9000 }),
    ])
    expect(r.slowestEndpoints).toHaveLength(1)
    expect(r.slowestEndpoints[0]).toMatchObject({
      method: 'GET',
      path: 'https://a.test/users/{userId}',
      count: 2,
      avgMs: 200,
      maxMs: 300,
    })
  })

  it('summarises each host', () => {
    const r = computeInsights([
      make({ host: 'a.test', time: 100 }),
      make({ host: 'a.test', time: 300, status: 500 }),
      make({ host: 'ads.test', time: 50 }),
    ])
    expect(r.hosts[0]).toMatchObject({ host: 'a.test', count: 2, failed: 1 })
    expect(r.hosts[1].host).toBe('ads.test')
  })
})