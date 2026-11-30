import type { BodyState, CapturedRequest, HarEntry, Timings } from '../types'
import { getBody, getEntry, saveBody, saveEntry } from './entryCache'
import { redactHeaders, redactParams, redactText, redactUrl } from './redactor'

// Bodies longer than this are cut off to keep the UI fast.
const MAX_BODY_CHARS = 1_000_000

// Only these content types are read immediately (keeps memory low).
const PREFETCH_TYPES = /json|xml|text\/plain|x-www-form-urlencoded/i
const PREFETCH_MAX_BYTES = 500_000

function limit(text: string) {
  return text.length > MAX_BODY_CHARS
    ? { text: text.slice(0, MAX_BODY_CHARS), truncated: true }
    : { text, truncated: false }
}

// Chrome uses -1 for "not applicable"
function normaliseTimings(t: Partial<Timings> | undefined): Timings {
  return {
    blocked: t?.blocked ?? -1,
    dns: t?.dns ?? -1,
    connect: t?.connect ?? -1,
    ssl: t?.ssl ?? -1,
    send: t?.send ?? -1,
    wait: t?.wait ?? -1,
    receive: t?.receive ?? -1,
  }
}

// Reads one response body from Chrome. Never throws: always resolves
// with a BodyState the UI can show.
function readBody(entry: HarEntry): Promise<BodyState> {
  return new Promise((resolve) => {
    try {
      entry.getContent((content, encoding) => {
        if (content === null || content === undefined || content === '') {
          resolve({
            status: 'unavailable',
            reason:
              'No body available. The response may be empty, a redirect, or Chrome no longer has it.',
          })
          return
        }
        if (encoding === 'base64') {
          resolve({ status: 'unavailable', reason: 'Binary content (image, font, video...) is not shown.' })
          return
        }
        const redacted = redactText(content, entry.response.content?.mimeType ?? '')
        const limited = limit(redacted.text)
        resolve({
          status: 'ready',
          text: limited.text,
          isJson: redacted.isJson,
          truncated: limited.truncated,
        })
      })
    } catch (err) {
      resolve({ status: 'unavailable', reason: `Could not read the body: ${String(err)}` })
    }
  })
}

// Converts Chrome's raw entry into our own redacted structure.
export function parseEntry(entry: HarEntry): CapturedRequest {
  const id = crypto.randomUUID()
  saveEntry(id, entry)

  // Read small JSON/text bodies now, while Chrome still has them.
  const mime = entry.response.content?.mimeType ?? ''
  const size = entry.response.content?.size ?? 0
  if (PREFETCH_TYPES.test(mime) && size <= PREFETCH_MAX_BYTES) {
    saveBody(id, readBody(entry))
  }

  const url = redactUrl(entry.request.url)
  let host = ''
  let path = url
  try {
    const u = new URL(url)
    host = u.host
    path = u.pathname + u.search
  } catch {
    // Keep the raw URL if it can't be parsed
  }

  const requestMimeType = entry.request.postData?.mimeType ?? ''
  const rawBody = entry.request.postData?.text
  let requestBody: CapturedRequest['requestBody'] = null
  if (rawBody) {
    const redacted = redactText(rawBody, requestMimeType)
    const limited = limit(redacted.text)
    requestBody = { text: limited.text, isJson: redacted.isJson, truncated: limited.truncated }
  }

  return {
    id,
    url,
    host,
    path,
    method: entry.request.method,
    status: entry.response.status,
    statusText: entry.response.statusText ?? '',
    time: Math.round(entry.time),
    startedAt: entry.startedDateTime,
    requestHeaders: redactHeaders(entry.request.headers ?? []),
    responseHeaders: redactHeaders(entry.response.headers ?? []),
    queryParams: redactParams(entry.request.queryString ?? []),
    requestBody,
    requestMimeType,
    responseMimeType: mime,
    responseSize: size,
    timings: normaliseTimings(entry.timings),
    body: { status: 'idle' },
  }
}

// Used by the Response tab. Uses the pre-fetched body if there is one,
// otherwise tries to read it now.
export function loadResponseBody(id: string): Promise<BodyState> {
  const prefetched = getBody(id)
  if (prefetched) return prefetched

  const entry = getEntry(id)
  if (!entry) {
    return Promise.resolve({ status: 'unavailable', reason: 'This request is no longer in memory.' })
  }
  return readBody(entry)
}