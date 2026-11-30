import { describe, expect, it } from 'vitest'
import type { CapturedRequest } from '../types'
import { buildHar, buildJsonExport } from './export'

const req: CapturedRequest = {
  id: '1',
  url: 'https://a.com/x?page=2',
  host: 'a.com',
  path: '/x?page=2',
  method: 'POST',
  status: 201,
  statusText: 'Created',
  time: 120,
  startedAt: '2026-01-01T00:00:00.000Z',
  requestHeaders: [{ name: 'Authorization', value: '[REDACTED]' }],
  responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
  queryParams: [],
  requestBody: { text: '{"a":1}', isJson: true, truncated: false },
  requestMimeType: 'application/json',
  responseMimeType: 'application/json',
  responseSize: 7,
  timings: { blocked: 0, dns: -1, connect: -1, ssl: -1, send: 1, wait: 100, receive: 5 },
  body: { status: 'ready', text: '{"ok":true}', isJson: true, truncated: false },
}

describe('buildJsonExport', () => {
  it('exports requests and keeps redacted values', () => {
    const out = JSON.parse(buildJsonExport([req]))
    expect(out.count).toBe(1)
    expect(out.requests[0].url).toBe(req.url)
    expect(out.requests[0].requestHeaders[0].value).toBe('[REDACTED]')
    expect(out.requests[0].responseBody).toBe('{"ok":true}')
  })

  it('uses null when the body was never read', () => {
    const out = JSON.parse(buildJsonExport([{ ...req, body: { status: 'idle' } }]))
    expect(out.requests[0].responseBody).toBeNull()
  })
})

describe('buildHar', () => {
  it('produces a HAR 1.2 structure', () => {
    const har = JSON.parse(buildHar([req]))
    expect(har.log.version).toBe('1.2')
    expect(har.log.entries).toHaveLength(1)
    const e = har.log.entries[0]
    expect(e.request.method).toBe('POST')
    expect(e.request.postData.text).toBe('{"a":1}')
    expect(e.request.queryString).toEqual([{ name: 'page', value: '2' }])
    expect(e.response.content.text).toBe('{"ok":true}')
  })

  it('omits response text when the body is unavailable', () => {
    const har = JSON.parse(buildHar([{ ...req, body: { status: 'unavailable', reason: 'x' } }]))
    expect(har.log.entries[0].response.content.text).toBeUndefined()
  })
})