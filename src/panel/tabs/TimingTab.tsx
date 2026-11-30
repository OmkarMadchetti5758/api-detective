import type { CapturedRequest } from '../../types'
import { formatMs } from '../../utils/format'

const PHASES = [
  ['blocked', 'Blocked'],
  ['dns', 'DNS lookup'],
  ['connect', 'Connecting'],
  ['ssl', 'SSL'],
  ['send', 'Sending'],
  ['wait', 'Waiting (server)'],
  ['receive', 'Downloading'],
] as const

export default function TimingTab({ request: r }: { request: CapturedRequest }) {
  const max = Math.max(...PHASES.map(([k]) => r.timings[k]), 1)

  return (
    <div className="space-y-3">
      <p className="text-sm">
        Total: <span className="font-mono">{r.time} ms</span>
      </p>
      {PHASES.map(([key, label]) => {
        const value = r.timings[key]
        return (
          <div key={key} className="grid grid-cols-[130px_1fr_70px] items-center gap-3 text-xs">
            <span className="text-gray-400">{label}</span>
            <div className="h-2 rounded bg-white/5">
              <div
                className="h-2 rounded bg-green-500"
                style={{ width: `${value > 0 ? (value / max) * 100 : 0}%` }}
              />
            </div>
            <span className="text-right font-mono">{formatMs(value)}</span>
          </div>
        )
      })}
    </div>
  )
}