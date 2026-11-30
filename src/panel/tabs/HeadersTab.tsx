import type { CapturedRequest } from '../../types'
import KeyValueTable from '../components/KeyValueTable'

export default function HeadersTab({ request: r }: { request: CapturedRequest }) {
  return (
    <div className="space-y-5">
      <p className="text-xs text-gray-500">
        Sensitive values (Authorization, Cookie, tokens) are hidden as{' '}
        <span className="text-amber-400">[REDACTED]</span>.
      </p>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">
          Response headers ({r.responseHeaders.length})
        </h3>
        <KeyValueTable rows={r.responseHeaders} empty="No response headers." />
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">
          Request headers ({r.requestHeaders.length})
        </h3>
        <KeyValueTable rows={r.requestHeaders} empty="No request headers." />
      </section>
    </div>
  )
}