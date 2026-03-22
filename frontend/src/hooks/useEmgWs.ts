import { useEffect, useMemo, useRef, useState } from 'react'

export type EmgWsMessage = {
  ts: number
  sample_rate: number
  window_size: number
  channels: number
  window: number[][]
  features: number[]
  prediction: null | { label: string; probs: Record<string, number> }
}

export function useEmgWs() {
  const [last, setLast] = useState<EmgWsMessage | null>(null)
  const [liveData, setLiveData] = useState<number[][] | null>(null)
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const pingTimer = useRef<number | null>(null)
  const reconnectTimer = useRef<number | null>(null)
  const reconnectAttempt = useRef(0)
  const lastRef = useRef<EmgWsMessage | null>(null)
  const windowRef = useRef<number[][] | null>(null)
  const renderTimer = useRef<number | null>(null)

  const wsUrl = useMemo(() => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${location.host}/api/ws/emg`
  }, [])

  useEffect(() => {
    let closedByCleanup = false

    const connect = () => {
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        reconnectAttempt.current = 0
        setConnected(true)
        try {
          ws.send('ping')
        } catch {
          // ignore
        }
        pingTimer.current = window.setInterval(() => {
          try {
            ws.send('ping')
          } catch {
            // ignore
          }
        }, 5000)
      }

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as EmgWsMessage
          lastRef.current = {
            ts: msg.ts,
            sample_rate: msg.sample_rate,
            window_size: msg.window_size,
            channels: msg.channels,
            window: [],
            features: [],
            prediction: msg.prediction,
          }
          windowRef.current = msg.window ?? null
        } catch {
          // ignore non-json
        }
      }

      ws.onclose = () => {
        setConnected(false)
        if (pingTimer.current) window.clearInterval(pingTimer.current)
        pingTimer.current = null
        if (closedByCleanup) return

        const attempt = (reconnectAttempt.current += 1)
        const backoff = Math.min(5000, 250 * Math.pow(2, attempt))
        reconnectTimer.current = window.setTimeout(connect, backoff)
      }

      ws.onerror = () => {
        // close will follow
      }
    }

    connect()
    // Render at most ~5fps to keep ReactFlow stable.
    renderTimer.current = window.setInterval(() => {
      if (lastRef.current) setLast(lastRef.current)
      if (windowRef.current) setLiveData(windowRef.current)
    }, 200)

    return () => {
      closedByCleanup = true
      try {
        wsRef.current?.close()
      } catch {
        // ignore
      }
      if (pingTimer.current) window.clearInterval(pingTimer.current)
      pingTimer.current = null
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current)
      reconnectTimer.current = null
      if (renderTimer.current) window.clearInterval(renderTimer.current)
      renderTimer.current = null
    }
  }, [wsUrl])

  return { connected, last, liveData }
}
