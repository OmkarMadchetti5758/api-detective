import type { Header } from '../types'

export const REDACTED = '[REDACTED]'

// Headers whose values must never be shown or exported.
const SENSITIVE_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-xsrf-token',
])

// Parameter / JSON key names that look sensitive.
const SENSITIVE_KEY =
  /(token|secret|password|passwd|authorization|api[-_]?key|apikey|session|cookie|credential)/i

export function redactHeaders(headers: Header[]): Header[] {
  return headers.map((h) =>
    SENSITIVE_HEADERS.has(h.name.toLowerCase()) ? { ...h, value: REDACTED } : h,
  )
}

// For HAR "queryString" arrays: [{ name, value }]
export function redactParams(params: Header[]): Header[] {
  return params.map((p) => (SENSITIVE_KEY.test(p.name) ? { ...p, value: REDACTED } : p))
}

// Matches key=value pairs in a URL query or a form-encoded body.
const PARAM = /([?&]|^)([^=&#?]+)=([^&#]*)/g

export function redactParamString(text: string): string {
  return text.replace(PARAM, (match, sep: string, key: string) =>
    SENSITIVE_KEY.test(key) ? `${sep}${key}=${REDACTED}` : match,
  )
}

export function redactUrl(url: string): string {
  return redactParamString(url)
}

// Recursively replaces values of sensitive keys in parsed JSON.
export function redactJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactJson)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SENSITIVE_KEY.test(k) ? REDACTED : redactJson(v),
      ]),
    )
  }
  return value
}

// Redacts a body. JSON is parsed and pretty-printed; form data is handled
// as key=value pairs; anything else is returned unchanged.
export function redactText(
  text: string,
  mimeType = '',
): { text: string; isJson: boolean } {
  const looksJson = /json/i.test(mimeType) || /^\s*[[{]/.test(text)
  if (looksJson) {
    try {
      const parsed = JSON.parse(text)
      return { text: JSON.stringify(redactJson(parsed), null, 2), isJson: true }
    } catch {
      // Malformed JSON: fall through and show it as plain text
    }
  }
  if (/x-www-form-urlencoded/i.test(mimeType)) {
    return { text: redactParamString(text), isJson: false }
  }
  return { text, isJson: false }
}