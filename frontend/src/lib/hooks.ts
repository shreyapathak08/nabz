import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from './api'

export function useClinic() {
  return useQuery({ queryKey: ['clinic'], queryFn: api.clinic, staleTime: 5 * 60_000 })
}

/** Tailwind breakpoints: md = 768px (tablet), lg = 1024px (laptop). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/**
 * Seconds remaining until an ISO instant. Derived on every render (never stored), so it is
 * correct on the very first render after `until` changes; a 1s interval just triggers re-renders.
 */
export function useCountdown(until?: string): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!until) return
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [until])
  return until ? Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000)) : 0
}

export type LiveState = 'connecting' | 'live' | 'offline'

/**
 * Subscribes to the staff Server-Sent Events stream and refetches queue data whenever
 * anything changes. Falls back to polling every 20s while the stream is down.
 */
export function useLiveQueue(enabled: boolean): LiveState {
  const qc = useQueryClient()
  const [state, setState] = useState<LiveState>('connecting')

  useEffect(() => {
    if (!enabled) return
    let es: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let poll: ReturnType<typeof setInterval> | undefined
    let closed = false

    const refresh = () => {
      qc.invalidateQueries({ queryKey: ['queue'] })
      qc.invalidateQueries({ queryKey: ['appointment'] })
    }

    const connect = () => {
      if (closed) return
      setState('connecting')
      es = new EventSource(api.streamUrl())
      es.addEventListener('hello', () => {
        setState('live')
        if (poll) clearInterval(poll)
        poll = undefined
        refresh()
      })
      es.addEventListener('queue', refresh)
      es.onerror = () => {
        es?.close()
        setState('offline')
        if (!poll) poll = setInterval(refresh, 20_000)
        retry = setTimeout(connect, 5_000)
      }
    }
    connect()

    return () => {
      closed = true
      es?.close()
      if (retry) clearTimeout(retry)
      if (poll) clearInterval(poll)
    }
  }, [enabled, qc])

  return state
}
