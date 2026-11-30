import type { CapturedRequest } from '../types'

// ---------- JSON export ----------

export function buildJsonExport(requests: CapturedRequest[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      tool: 'API Detective',
      note: 'Sensitive values were redacted at capture time.',
      count: requests.length,
      requests: requests.map((r) => ({
        method: r.method,
        url: r.url,
        status: r.status,
        statusText: r.statusText,
        timeMs: r.time,
        startedAt: r.startedAt,
        requestHeaders: r.requestHeaders,
        responseHeaders: r.responseHeaders,
        queryParams: r.queryParams,
        requestBody: r.requestBody?.text ?? null,
        responseMimeType: r.responseMimeType,
        responseSize: r.responseSize,
        // Only include a response body that was actually read.
        responseBody: r.body.status === 'ready' ? r.body.text : null,
        timings: r.timings,
      })),
    },
    null,
    2,
  )
}

// ---------- HAR export ----------

// Splits a URL's query string into HAR's { name, value } list.
function urlToQueryString(url: string): { name: string; value: string }[] {
  try {
    const u = new URL(url)
    return Array.from(u.searchParams.entries()).map(([name, value]) => ({ name, value }))
  } catch {
    return []
  }
}

export function buildHar(requests: CapturedRequest[]): string {
  const har = {
    log: {
      version: '1.2',
      creator: { name: 'API Detective', version: '0.1.0' },
      entries: requests.map((r) => {
        const body = r.body.status === 'ready' ? r.body.text : undefined
        return {
          startedDateTime: r.startedAt,
          time: r.time,
          request: {
            method: r.method,
            url: r.url,
            httpVersion: 'HTTP/1.1',
            cookies: [],
            headers: r.requestHeaders,
            queryString: r.queryParams.length > 0 ? r.queryParams : urlToQueryString(r.url),
            headersSize: -1,
            bodySize: r.requestBody ? r.requestBody.text.length : 0,
            ...(r.requestBody && {
              postData: { mimeType: r.requestMimeType || 'text/plain', text: r.requestBody.text },
            }),
          },
          response: {
            status: r.status,
            statusText: r.statusText,
            httpVersion: 'HTTP/1.1',
            cookies: [],
            headers: r.responseHeaders,
            content: {
              size: r.responseSize,
              mimeType: r.responseMimeType,
              ...(body !== undefined && { text: body }),
            },
            redirectURL: '',
            headersSize: -1,
            bodySize: r.responseSize,
          },
          cache: {},
          timings: r.timings,
        }
      }),
    },
  }
  return JSON.stringify(har, null, 2)
}

// ---------- Download helper ----------

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Free the memory after the download has started
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportFilename(ext: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return `api-detective-${stamp}.${ext}`
}