import type { CapturedRequest } from '../../types'
import CodeBlock from '../components/CodeBlock'
import KeyValueTable from '../components/KeyValueTable'

export default function PayloadTab({ request: r }: { request: CapturedRequest }) {
  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">
          Query parameters ({r.queryParams.length})
        </h3>
        <KeyValueTable rows={r.queryParams} empty="No query parameters." />
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">
          Request body {r.requestMimeType && `(${r.requestMimeType})`}
        </h3>
        {r.requestBody ? (
          <>
            {r.requestBody.truncated && (
              <p className="mb-2 text-xs text-amber-400">Body was too large and has been cut off.</p>
            )}
            <CodeBlock text={r.requestBody.text} />
          </>
        ) : (
          <p className="text-xs text-gray-500">This request has no body.</p>
        )}
      </section>
    </div>
  )
}