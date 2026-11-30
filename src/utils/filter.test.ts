import { describe, expect, it } from 'vitest'
import { DEFAULT_FILTERS, filterRequests } from './filter'

const list = [
  { method: 'GET', status: 200, url: 'https://a.com/users' },
  { method: 'POST', status: 500, url: 'https://a.com/login' },
  { method: 'DELETE', status: 404, url: 'https://b.com/users/1' },
  { method: 'GET', status: 0, url: 'https://c.com/blocked' },
]

describe('filterRequests', () => {
  it('returns everything with default filters', () => {
    expect(filterRequests(list, DEFAULT_FILTERS)).toHaveLength(4)
  })

  it('filters by method', () => {
    const r = filterRequests(list, { ...DEFAULT_FILTERS, methods: ['GET'] })
    expect(r).toHaveLength(2)
  })

  it('filters by status group', () => {
    expect(filterRequests(list, { ...DEFAULT_FILTERS, status: '4xx' })).toHaveLength(1)
    expect(filterRequests(list, { ...DEFAULT_FILTERS, status: 'failed' })).toHaveLength(3)
  })

  it('searches the URL, ignoring case', () => {
    const r = filterRequests(list, { ...DEFAULT_FILTERS, search: 'USERS' })
    expect(r).toHaveLength(2)
  })

  it('combines filters', () => {
    const r = filterRequests(list, { methods: ['DELETE'], status: '4xx', search: 'users' })
    expect(r).toHaveLength(1)
  })
})