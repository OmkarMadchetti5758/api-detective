import { useState } from 'react'

interface Props {
  text?: string
  getText?: () => string // use for expensive values: only runs on click
  label?: string
}

export default function CopyButton({ text, getText, label = 'Copy' }: Props) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const value = getText ? getText() : (text ?? '')
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Fallback for when the Clipboard API is blocked
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <button onClick={copy} className="rounded bg-white/10 px-2 py-0.5 text-xs hover:bg-white/20">
      {copied ? 'Copied' : label}
    </button>
  )
}