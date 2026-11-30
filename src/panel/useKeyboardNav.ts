import { useEffect } from 'react'
import { filterRequests } from '../utils/filter'
import { useStore } from './store'

// Up/Down arrows move the selection through the visible list. Esc clears it.
export function useKeyboardNav() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Don't steal keys while the user is typing in a field.
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
        return
      }

      const { requests, filters, selectedId, select } = useStore.getState()

      if (e.key === 'Escape') {
        select(null)
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return

      const visible = filterRequests(requests, filters)
      if (visible.length === 0) return
      e.preventDefault()

      const index = visible.findIndex((r) => r.id === selectedId)
      let next: number
      if (index < 0) next = e.key === 'ArrowDown' ? 0 : visible.length - 1
      else next = e.key === 'ArrowDown' ? Math.min(index + 1, visible.length - 1) : Math.max(index - 1, 0)

      select(visible[next].id)
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}