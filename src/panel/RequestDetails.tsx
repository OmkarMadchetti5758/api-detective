import { useEffect, useState } from 'react'
import { loadResponseBody } from '../utils/parser'
import { useStore } from './store'
import HeadersTab from './tabs/HeadersTab'
import OverviewTab from './tabs/OverviewTab'
import PayloadTab from './tabs/PayloadTab'
import ResponseTab from './tabs/ResponseTab'
import TimingTab from './tabs/TimingTab'

const TABS = ['Overview', 'Headers', 'Payload', 'Response', 'Timing'] as const
type Tab = (typeof TABS)[number]

export default function RequestDetails() {
  const request = useStore((s) => s.requests.find((r) => r.id === s.selectedId))
  const setBody = useStore((s) => s.setBody)
  const [tab, setTab] = useState<Tab>('Overview')

  const id = request?.id
  const bodyStatus = request?.body.status

  // Fetch the response body once, when a request is first selected.
  useEffect(() => {
    if (!id || bodyStatus !== 'idle') return
    setBody(id, { status: 'loading' })
    loadResponseBody(id).then((body) => setBody(id, body))
  }, [id, bodyStatus, setBody])

  if (!request) {
    return <p className="p-6 text-gray-500">Select a request to see its details.</p>
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex border-b border-white/10">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs ${
              tab === t ? 'border-b-2 border-green-400 text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto p-4">
        {tab === 'Overview' && <OverviewTab request={request} />}
        {tab === 'Headers' && <HeadersTab request={request} />}
        {tab === 'Payload' && <PayloadTab request={request} />}
        {tab === 'Response' && <ResponseTab request={request} />}
        {tab === 'Timing' && <TimingTab request={request} />}
      </div>
    </div>
  )
}