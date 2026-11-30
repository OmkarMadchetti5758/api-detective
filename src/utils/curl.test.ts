import { describe, expect, it } from 'vitest'
import type { CapturedRequest } from '../types'
import { buildCurl } from './curl'

const req: CapturedRequest = {
  id: '1',
  url: 'https://a.com/x',
  host: 'a.com',
  path: '/x',
  method: 'POST',
  status: 200,
  statusText: 'OK',
  time: 10,
  startedAt: '2026-01-01T00:00:00Z',
  requestHeaders: [
    { name: ':authority', value: 'a.com' },
    { name: 'Host', value: 'a.com' },
    { name: 'Authorization', value: '[REDACTED]' },
    { name: 'Content-Type', value: 'application/json' },
  ],
  responseHeaders: [],
  queryParams: [],
  requestBody: { text: `{"name":"O'Brien"}`, isJson: true, truncated: false },
  requestMimeType: 'application/json',
  responseMimeType: '',
  responseSize: 0,
  timings: { blocked: -1, dns: -1, connect: -1, ssl: -1, send: -1, wait: -1, receive: -1 },
  body: { status: 'idle' },
}

describe('buildCurl', () => {
  it('builds a POST command and skips pseudo/auto headers', () => {
    const out = buildCurl(req)
    expect(out).toContain("curl 'https://a.com/x'")
    expect(out).toContain('-X POST')
    expect(out).toContain("-H 'Content-Type: application/json'")
    expect(out).not.toContain(':authority')
    expect(out).not.toContain('Host:')
  })

  it('keeps redacted values, never real secrets', () => {
    expect(buildCurl(req)).toContain('Authorization: [REDACTED]')
  })

  it('escapes single quotes in the body', () => {
    expect(buildCurl(req)).toContain(`O'\\''Brien`)
  })

  it('omits -X for GET', () => {
    expect(buildCurl({ ...req, method: 'GET', requestBody: null })).not.toContain('-X')
  })
})