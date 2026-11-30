import { DEFAULT_FILTERS, type Filters } from './filter'

export interface Settings {
  filters: Filters
  sidebarWidth: number // percentage of the window, 20 to 70
  recording: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  filters: DEFAULT_FILTERS,
  sidebarWidth: 40,
  recording: true,
}

const KEY = 'api-detective-settings'

// Checks saved data and falls back to defaults for anything invalid,
// so old or corrupted settings can never break the panel.
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const f = (r.filters && typeof r.filters === 'object' ? r.filters : {}) as Record<string, any>

  const statuses = ['all', '2xx', '3xx', '4xx', '5xx', 'failed']
  const width = typeof r.sidebarWidth === 'number' ? r.sidebarWidth : DEFAULT_SETTINGS.sidebarWidth

  return {
    filters: {
      methods: Array.isArray(f.methods) ? f.methods.filter((m: unknown) => typeof m === 'string') : [],
      status: statuses.includes(f.status) ? f.status : 'all',
      search: typeof f.search === 'string' ? f.search : '',
    },
    sidebarWidth: Math.min(70, Math.max(20, width)),
    recording: typeof r.recording === 'boolean' ? r.recording : true,
  }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const data = await chrome.storage.local.get(KEY)
    return sanitizeSettings(data[KEY])
  } catch (err) {
    console.error('API Detective: could not load settings', err)
    return DEFAULT_SETTINGS
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  try {
    await chrome.storage.local.set({ [KEY]: settings })
  } catch (err) {
    console.error('API Detective: could not save settings', err)
  }
}