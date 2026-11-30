import { useRef } from 'react'
import { useStore } from '../store'

// A thin draggable bar between the list and the details.
// `containerRef` is the element whose width the percentage is based on.
export default function Resizer({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const setSidebarWidth = useStore((s) => s.setSidebarWidth)
  const dragging = useRef(false)

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const percent = ((e.clientX - rect.left) / rect.width) * 100
    setSidebarWidth(Math.min(70, Math.max(20, percent)))
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    dragging.current = false
    e.currentTarget.releasePointerCapture(e.pointerId)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="w-1 shrink-0 cursor-col-resize bg-white/10 hover:bg-green-500/50"
    />
  )
}