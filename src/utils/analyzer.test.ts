import { describe, expect, it } from 'vitest'
import type { CapturedRequest } from '../types'
import { analyzeRequest, explainStatus, topSeverity } from './analyzer'

const base: CapturedRequest = {
  id: '1',
  url: 'https://a.com/x',
  host: 'a.com',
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
  responseSize: 100,
  timings: { blocked: -1, dns: -1, connect: -1, ssl: -1, send: -1, wait: -1, receive: -1 },
  body: { status: 'ready', text: '{"a":1}', isJson: true, truncated: false },
}

const ids = (r: CapturedRequest) => analyzeRequest(r).map((f) => f.id)

describe('analyzeRequest', () => {
  it('finds nothing wrong with a healthy request', () => {
    expect(analyzeRequest(base)).toEqual([])
  })

  it('flags failed requests', () => {
    expect(ids({ ...base, status: 0 })).toContain('no-response')
    expect(ids({ ...base, status: 500 })).toContain('server-error')
    expect(ids({ ...base, status: 404 })).toContain('client-error')
  })

  it('flags slow and large responses', () => {
    expect(ids({ ...base, time: 2500 })).toContain('slow')
    expect(ids({ ...base, responseSize: 5_000_000 })).toContain('large')
  })

  it('flags malformed JSON', () => {
    const r = { ...base, body: { status: 'ready', text: '{oops', isJson: false, truncated: false } as const }
    expect(ids(r)).toContain('malformed-json')
  })

  it('does not call truncated JSON malformed', () => {
    const r = { ...base, body: { status: 'ready', text: '{"a":', isJson: false, truncated: true } as const }
    expect(ids(r)).not.toContain('malformed-json')
  })

  it('flags empty bodies and empty JSON', () => {
    const empty = { ...base, body: { status: 'ready', text: '  ', isJson: false, truncated: false } as const }
    expect(ids(empty)).toContain('empty-body')
    const arr = { ...base, body: { status: 'ready', text: '[]', isJson: true, truncated: false } as const }
    expect(ids(arr)).toContain('empty-array')
  })

  it('does not flag a missing body on 204', () => {
    const r = { ...base, status: 204, body: { status: 'unavailable', reason: 'x' } as const }
    expect(ids(r)).not.toContain('body-missing')
  })

  it('sorts the worst finding first', () => {
    const f = analyzeRequest({ ...base, status: 500, time: 3000 })
    expect(topSeverity(f)).toBe('error')
  })
})

describe('explainStatus', () => {
  it('explains known and unknown codes', () => {
    expect(explainStatus(401).label).toBe('Unauthorized')
    expect(explainStatus(418).tone).toBe('warning')
    expect(explainStatus(0).tone).toBe('error')
  })
})