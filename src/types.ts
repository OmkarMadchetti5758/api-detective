export interface Header {
  name: string
  value: string
}

export interface Timings {
  blocked: number
  dns: number
  connect: number
  ssl: number
  send: number
  wait: number
  receive: number
}

export type BodyState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; text: string; isJson: boolean; truncated: boolean }
  | { status: 'unavailable'; reason: string }

// The parts of Chrome's network entry (HAR format) that we use.
export interface HarEntry {
  startedDateTime: string
  time: number
  request: {
    method: string
    url: string
    headers: Header[]
    queryString: Header[]
    postData?: { mimeType?: string; text?: string }
  }
  response: {
    status: number
    statusText: string
    headers: Header[]
    content: { size?: number; mimeType?: string }
  }
  timings: Partial<Timings>
  getContent(callback: (content: string | null, encoding: string) => void): void
}

// What we store and display. Already redacted.
export interface CapturedRequest {
  id: string
  url: string
  host: string
  path: string
  method: string
  status: number
  statusText: string
  time: number
  startedAt: string
  requestHeaders: Header[]
  responseHeaders: Header[]
  queryParams: Header[]
  requestBody: { text: string; isJson: boolean; truncated: boolean } | null
  requestMimeType: string
  responseMimeType: string
  responseSize: number
  timings: Timings
  body: BodyState
}