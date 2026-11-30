import { describe, expect, it } from 'vitest'
import { REDACTED, redactHeaders, redactText, redactUrl } from './redactor'

describe('redactHeaders', () => {
  it('hides sensitive headers regardless of case', () => {
    const result = redactHeaders([
      { name: 'Authorization', value: 'Bearer abc' },
      { name: 'cookie', value: 'sid=1' },
      { name: 'Content-Type', value: 'application/json' },
    ])
    expect(result[0].value).toBe(REDACTED)
    expect(result[1].value).toBe(REDACTED)
    expect(result[2].value).toBe('application/json')
  })
})

describe('redactUrl', () => {
  it('hides sensitive query params and keeps the rest', () => {
    const url = redactUrl('https://x.com/a?id=5&access_token=abc&page=2')
    expect(url).toContain('id=5')
    expect(url).toContain('page=2')
    expect(url).toContain(`access_token=${REDACTED}`)
    expect(url).not.toContain('abc')
  })
})

describe('redactText', () => {
  it('hides sensitive JSON keys, including nested ones', () => {
    const { text, isJson } = redactText('{"user":{"name":"a","password":"p"}}', 'application/json')
    expect(isJson).toBe(true)
    expect(text).toContain('"name": "a"')
    expect(text).not.toContain('"p"')
  })

  it('returns malformed JSON as plain text', () => {
    const { text, isJson } = redactText('{oops', 'application/json')
    expect(isJson).toBe(false)
    expect(text).toBe('{oops')
  })

  it('leaves normal text alone', () => {
    expect(redactText('hello', 'text/plain').text).toBe('hello')
  })
})