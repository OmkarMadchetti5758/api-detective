import type { CapturedRequest } from '../types'

// ---------- HTTP status explanations (unchanged from Milestone 2) ----------

export interface StatusInfo {
  label: string
  summary: string
  tips: string[]
  tone: 'success' | 'info' | 'warning' | 'error'
}

const KNOWN: Record<number, Omit<StatusInfo, 'tone'>> = {
  200: { label: 'OK', summary: 'The request succeeded.', tips: [] },
  201: { label: 'Created', summary: 'A new resource was created.', tips: [] },
  204: { label: 'No Content', summary: 'Success, but the server returned no body on purpose.', tips: [] },
  301: { label: 'Moved Permanently', summary: 'The URL has moved for good.', tips: ['Update your code to use the new URL (see the Location header).'] },
  302: { label: 'Found (Redirect)', summary: 'The browser is being redirected to another URL.', tips: ['Check the Location response header.'] },
  304: { label: 'Not Modified', summary: 'The cached copy is still valid.', tips: [] },
  400: { label: 'Bad Request', summary: 'The server could not understand the request.', tips: ['Check the request body and query parameters.', 'Check that the JSON is valid and required fields are present.'] },
  401: { label: 'Unauthorized', summary: 'You are not authenticated.', tips: ['Is the Authorization header or token missing or expired?', 'Try logging in again.'] },
  403: { label: 'Forbidden', summary: 'You are logged in but not allowed to do this.', tips: ['Check the user role or permissions.', 'Check CORS or API key restrictions.'] },
  404: { label: 'Not Found', summary: 'The resource or URL does not exist.', tips: ['Check the URL for typos.', 'Check the ID in the path exists.'] },
  405: { label: 'Method Not Allowed', summary: 'This URL does not accept this HTTP method.', tips: ['Check whether you should use GET, POST, PUT or DELETE.'] },
  409: { label: 'Conflict', summary: 'The request conflicts with the current state.', tips: ['The item may already exist or was changed by someone else.'] },
  422: { label: 'Unprocessable Entity', summary: 'The data was understood but failed validation.', tips: ['Read the response body for field errors.'] },
  429: { label: 'Too Many Requests', summary: 'You hit a rate limit.', tips: ['Wait and retry.', 'Check the Retry-After header.'] },
  500: { label: 'Internal Server Error', summary: 'The server crashed while handling the request.', tips: ['This is usually a backend bug. Check the server logs.'] },
  502: { label: 'Bad Gateway', summary: 'A gateway or proxy got a bad response from the server behind it.', tips: ['The backend may be down or restarting.'] },
  503: { label: 'Service Unavailable', summary: 'The server is overloaded or down for maintenance.', tips: ['Retry after a while.'] },
  504: { label: 'Gateway Timeout', summary: 'The server behind the gateway took too long.', tips: ['The backend is slow or stuck.'] },
}

export function explainStatus(status: number): StatusInfo {
  const tone: StatusInfo['tone'] =
    status === 0 || status >= 500 ? 'error'
    : status >= 400 ? 'warning'
    : status >= 300 ? 'info'
    : 'success'

  if (status === 0) {
    return {
      label: 'No response',
      summary: 'The request failed before getting a response.',
      tips: [
        'Blocked by CORS, an ad blocker, or the browser?',
        'Is the server offline or the network down?',
        'Was the request cancelled by the page?',
      ],
      tone,
    }
  }

  const known = KNOWN[status]
  if (known) return { ...known, tone }

  const fallback =
    status >= 500 ? 'Server error.'
    : status >= 400 ? 'Client error: something is wrong with the request.'
    : status >= 300 ? 'Redirection.'
    : 'Success.'
  return { label: String(status), summary: fallback, tips: [], tone }
}

// ---------- Findings (new) ----------

export type Severity = 'error' | 'warning' | 'info'

export interface Finding {
  id: string
  severity: Severity
  message: string
}

export const SLOW_MS = 1000
export const LARGE_BYTES = 1_000_000

// Statuses that normally have no body, so an empty body is not a problem.
const NO_BODY_STATUSES = new Set([204, 205, 304])

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 }

// Looks at a captured request and returns a list of problems.
// Runs on the (already redacted) data only. Never throws.
export function analyzeRequest(r: CapturedRequest): Finding[] {
  const out: Finding[] = []

  if (r.status === 0) {
    out.push({ id: 'no-response', severity: 'error', message: 'No response received (blocked, offline, or cancelled).' })
  } else if (r.status >= 500) {
    out.push({ id: 'server-error', severity: 'error', message: `Server error (${r.status}).` })
  } else if (r.status >= 400) {
    out.push({ id: 'client-error', severity: 'warning', message: `Client error (${r.status}).` })
  }

  if (r.time >= SLOW_MS) {
    out.push({ id: 'slow', severity: 'warning', message: `Slow request: ${r.time} ms.` })
  }

  if (r.responseSize >= LARGE_BYTES) {
    out.push({
      id: 'large',
      severity: 'info',
      message: `Large response: ${(r.responseSize / 1024 / 1024).toFixed(2)} MB.`,
    })
  }

  // Body checks only make sense once the body has been read.
  const body = r.body
  const isJsonType = /json/i.test(r.responseMimeType)

  if (body.status === 'ready') {
    if (body.text.trim() === '') {
      out.push({ id: 'empty-body', severity: 'warning', message: 'The response body is empty.' })
    } else if (isJsonType && !body.isJson && !body.truncated) {
      out.push({
        id: 'malformed-json',
        severity: 'error',
        message: 'The response says it is JSON, but it could not be parsed (malformed JSON).',
      })
    } else if (body.isJson) {
      try {
        const parsed: unknown = JSON.parse(body.text)
        if (parsed === null) {
          out.push({ id: 'null-json', severity: 'info', message: 'The JSON response is null.' })
        } else if (Array.isArray(parsed) && parsed.length === 0) {
          out.push({ id: 'empty-array', severity: 'info', message: 'The JSON response is an empty array.' })
        } else if (typeof parsed === 'object' && Object.keys(parsed).length === 0) {
          out.push({ id: 'empty-object', severity: 'info', message: 'The JSON response is an empty object.' })
        }
      } catch {
        // Not parseable after redaction: nothing more to check
      }
    }
  } else if (body.status === 'unavailable' && isJsonType && r.status >= 200 && r.status < 300) {
    if (!NO_BODY_STATUSES.has(r.status)) {
      out.push({
        id: 'body-missing',
        severity: 'info',
        message: 'A JSON response was expected but its body could not be read.',
      })
    }
  }

  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
}

// The worst severity in a list, or null if there are no findings.
export function topSeverity(findings: Finding[]): Severity | null {
  return findings.length > 0 ? findings[0].severity : null
}