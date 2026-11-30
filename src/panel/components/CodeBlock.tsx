import CopyButton from './CopyButton'

export default function CodeBlock({ text }: { text: string }) {
  return (
    <div className="relative">
      <div className="absolute right-2 top-2">
        <CopyButton text={text} />
      </div>
      <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded border border-white/10 bg-black/30 p-3 pr-16 font-mono text-xs">
        {text}
      </pre>
    </div>
  )
}