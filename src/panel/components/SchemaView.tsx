import { useMemo, useState } from 'react'
import { generateJsonSchema, generateTypeScript, inferSchema } from '../../utils/schema'
import CodeBlock from './CodeBlock'

type Format = 'ts' | 'json'

const FORMATS: [Format, string][] = [
  ['ts', 'TypeScript'],
  ['json', 'JSON Schema'],
]

export default function SchemaView({ text }: { text: string }) {
  const [format, setFormat] = useState<Format>('ts')

  // Inferred once per response. Only the chosen output is generated on switch.
  const schema = useMemo(() => {
    try {
      return inferSchema(JSON.parse(text))
    } catch {
      return null
    }
  }, [text])

  const output = useMemo(() => {
    if (!schema) return ''
    return format === 'ts' ? generateTypeScript(schema, 'Response') : generateJsonSchema(schema)
  }, [schema, format])

  if (!schema) return <p className="text-xs text-red-400">Could not read this JSON.</p>

  return (
    <div className="space-y-2">
      <div className="flex gap-1 text-xs">
        {FORMATS.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFormat(value)}
            className={`rounded px-2 py-0.5 ${
              format === value ? 'bg-green-500/20 text-green-300' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-gray-500">
        Inferred from this one response. Fields that are missing or null here may behave differently in
        other responses. Use the Docs dialog to merge several responses.
      </p>
      <CodeBlock text={output} />
    </div>
  )
}