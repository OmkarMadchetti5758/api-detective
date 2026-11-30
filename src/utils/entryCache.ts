import type { BodyState, HarEntry } from '../types'

// Raw Chrome entries and pre-fetched bodies live outside React state,
// so storing them never triggers a re-render.
const entries = new Map<string, HarEntry>()
const bodies = new Map<string, Promise<BodyState>>()

export const saveEntry = (id: string, entry: HarEntry) => entries.set(id, entry)
export const getEntry = (id: string) => entries.get(id)

export const saveBody = (id: string, body: Promise<BodyState>) => bodies.set(id, body)
export const getBody = (id: string) => bodies.get(id)

export function deleteEntry(id: string) {
  entries.delete(id)
  bodies.delete(id)
}

export function clearEntries() {
  entries.clear()
  bodies.clear()
}