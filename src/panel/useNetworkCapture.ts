import { useEffect } from 'react'
import type { HarEntry } from '../types'
import { parseEntry } from '../utils/parser'
import { useStore } from './store'

// Listens to finished network requests and saves them in the store.
export function useNetworkCapture() {
  useEffect(() => {
    const handler = (entry: chrome.devtools.network.Request) => {
      if (!useStore.getState().recording) return
      try {
        useStore.getState().addRequest(parseEntry(entry as unknown as HarEntry))
      } catch (err) {
        console.error('API Detective: could not parse a request', err)
      }
    }

    chrome.devtools.network.onRequestFinished.addListener(handler)
    return () => chrome.devtools.network.onRequestFinished.removeListener(handler)
  }, [])
}