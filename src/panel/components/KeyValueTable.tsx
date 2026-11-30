import type { Header } from '../../types'
import { REDACTED } from '../../utils/redactor'

export default function KeyValueTable({ rows, empty = 'None' }: { rows: Header[]; empty?: string }) {
  if (rows.length === 0) return <p className="text-xs text-gray-500">{empty}</p>
  return (
    <table className="w-full table-fixed text-xs">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-white/5 align-top">
            <td className="w-1/3 break-all py-1 pr-3 font-mono text-gray-400">{r.name}</td>
            <td className={`break-all py-1 font-mono ${r.value === REDACTED ? 'text-amber-400' : ''}`}>
              {r.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}