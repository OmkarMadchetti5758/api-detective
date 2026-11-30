export function statusColor(status: number): string {
  if (status === 0 || status >= 400) return 'text-red-400'
  if (status >= 300) return 'text-yellow-400'
  return 'text-green-400'
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export function formatMs(ms: number): string {
  return ms < 0 ? '-' : `${Math.round(ms * 10) / 10} ms`
}