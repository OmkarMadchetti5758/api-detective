import { create } from 'zustand'
import type { BodyState, CapturedRequest } from '../types'
import { clearEntries, deleteEntry } from '../utils/entryCache'
import { DEFAULT_FILTERS, type Filters, type StatusFilter } from '../utils/filter'
import { DEFAULT_SETTINGS, type Settings } from '../utils/settings'

// Keep memory under control: drop the oldest requests beyond this.
const MAX_REQUESTS = 1000

interface State {
  requests: CapturedRequest[]
  selectedId: string | null
  recording: boolean
  filters: Filters
  sidebarWidth: number
  settingsLoaded: boolean
  compareMode: boolean
  compareIds: string[] // up to 2: [A, B]
  addRequest: (r: CapturedRequest) => void
  select: (id: string | null) => void
  setBody: (id: string, body: BodyState) => void
  clear: () => void
  toggleRecording: () => void
  setSearch: (search: string) => void
  toggleMethod: (method: string) => void
  setStatusFilter: (status: StatusFilter) => void
  resetFilters: () => void
  setSidebarWidth: (width: number) => void
  applySettings: (settings: Settings) => void
  toggleCompareMode: () => void
  toggleCompareId: (id: string) => void
}

export const useStore = create<State>((set) => ({
  requests: [],
  selectedId: null,
  recording: DEFAULT_SETTINGS.recording,
  filters: DEFAULT_FILTERS,
  sidebarWidth: DEFAULT_SETTINGS.sidebarWidth,
  settingsLoaded: false,
  compareMode: false,
  compareIds: [],

  addRequest: (r) =>
    set((s) => {
      const next = [...s.requests, r]
      if (next.length > MAX_REQUESTS) {
        const dropped = next.splice(0, next.length - MAX_REQUESTS)
        dropped.forEach((d) => deleteEntry(d.id))
      }
      return { requests: next }
    }),

  select: (id) => set({ selectedId: id }),

  setBody: (id, body) =>
    set((s) => ({
      requests: s.requests.map((r) => (r.id === id ? { ...r, body } : r)),
    })),

  clear: () => {
    clearEntries()
    set({ requests: [], selectedId: null, compareIds: [] })
  },

  toggleRecording: () => set((s) => ({ recording: !s.recording })),

  setSearch: (search) => set((s) => ({ filters: { ...s.filters, search } })),

  toggleMethod: (method) =>
    set((s) => {
      const has = s.filters.methods.includes(method)
      const methods = has
        ? s.filters.methods.filter((m) => m !== method)
        : [...s.filters.methods, method]
      return { filters: { ...s.filters, methods } }
    }),

  setStatusFilter: (status) => set((s) => ({ filters: { ...s.filters, status } })),

  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  setSidebarWidth: (sidebarWidth) => set({ sidebarWidth }),

  applySettings: (settings) =>
    set({
      filters: settings.filters,
      sidebarWidth: settings.sidebarWidth,
      recording: settings.recording,
      settingsLoaded: true,
    }),

  // Turning compare mode off forgets the picks.
  toggleCompareMode: () =>
    set((s) => ({ compareMode: !s.compareMode, compareIds: [] })),

  // Click a picked row again to unpick it. A third pick replaces the oldest.
  toggleCompareId: (id) =>
    set((s) => {
      if (s.compareIds.includes(id)) {
        return { compareIds: s.compareIds.filter((x) => x !== id) }
      }
      if (s.compareIds.length < 2) return { compareIds: [...s.compareIds, id] }
      return { compareIds: [s.compareIds[1], id] }
    }),
}))