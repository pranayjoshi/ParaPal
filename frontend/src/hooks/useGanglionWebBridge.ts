import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { api } from '../lib/api'

type GanglionSample = {
  data: number[] // channelData in volts
  timestamp: number
}

type GanglionModule = {
  default: {
    device: new () => {
      connect: () => Promise<void>
      start: () => Promise<void>
      disconnect: () => void
      stream: { subscribe: (fn: (s: GanglionSample) => void) => { unsubscribe?: () => void } }
      connectionStatus?: { value?: boolean }
    }
  }
}

/** 0-based Ganglion channel; must match backend `emg_active_channel_index` (2 = Ch3). */
const ACTIVE_CHANNEL_INDEX = 2

export type GanglionBridgeState = {
  supported: boolean
  connected: boolean
  forwarding: boolean
  error: string | null
  sentSamples: number
  receivedSamples: number
}

export function useGanglionWebBridge(opts: { enabled: boolean; sampleRate: number; batchSamples?: number }) {
  const supported = typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'bluetooth' in navigator
  const [connected, setConnected] = useState(false)
  const [forwarding, setForwarding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentSamples, setSentSamples] = useState(0)
  const [receivedSamples, setReceivedSamples] = useState(0)
  const sentRef = useRef(0)
  const receivedRef = useRef(0)

  const devRef = useRef<null | InstanceType<GanglionModule['default']['device']>>(null)
  const subRef = useRef<null | { unsubscribe?: () => void }>(null)
  /** Only the active electrode (Ch3 = index 2) — matches backend single-channel pipeline */
  const bufferRef = useRef<number[]>([])

  const batchN = opts.batchSamples ?? 10

  const resetBuffers = useCallback(() => {
    bufferRef.current = []
  }, [])

  const flush = useCallback(async () => {
    const buf = bufferRef.current
    const n = buf.length
    if (n <= 0) return
    const clean = buf.map((v) => (Number.isFinite(v) ? v : 0))
    bufferRef.current = []
    await api.ingestEmg({ sample_rate: opts.sampleRate, data: [clean] })
    sentRef.current += n
  }, [opts.sampleRate])

  const ensureBackendReady = useCallback(async () => {
    const st = await api.status()
    if (!st.connected || st.device?.board_id !== -99) {
      await api.connect({ board_id: -99, name: 'Web Bluetooth (browser bridge)' })
    }
    const st2 = await api.status()
    if (!st2.streaming) {
      await api.streamStart({ window_size: 256, interval_s: 0.1 })
    }
  }, [])

  const connect = useCallback(async () => {
    setError(null)
    if (!supported) throw new Error('Web Bluetooth not supported in this browser.')

    const url = new URL('/ganglion.esm.js', window.location.href).toString()
    const mod = (await import(/* @vite-ignore */ url)) as unknown as GanglionModule
    const Dev = mod.default.device
    const dev = new Dev()
    devRef.current = dev

    const picked = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [0xfe84],
    })

    ;(dev as any).device = picked
    ;(dev as any).addDisconnectedEvent?.()
    const gatt = await picked.gatt!.connect()
    ;(dev as any).gatt = gatt
    ;(dev as any).deviceName = gatt.device.name
    const service = await gatt.getPrimaryService(0xfe84)
    ;(dev as any).service = service
    const chars = await service.getCharacteristics()
    ;(dev as any).setCharacteristics?.(chars)
    ;(dev as any).connectionStatus?.next?.(true)

    await dev.start()
    setConnected(true)
  }, [supported])

  const disconnect = useCallback(() => {
    setForwarding(false)
    subRef.current?.unsubscribe?.()
    subRef.current = null
    resetBuffers()
    devRef.current?.disconnect()
    devRef.current = null
    setConnected(false)
    sentRef.current = 0
    receivedRef.current = 0
    setSentSamples(0)
    setReceivedSamples(0)
  }, [resetBuffers])

  const startForwarding = useCallback(async () => {
    setError(null)
    const dev = devRef.current
    if (!dev) throw new Error('Ganglion device not connected.')
    if (subRef.current) return

    await ensureBackendReady()
    setForwarding(true)
    subRef.current = dev.stream.subscribe((s) => {
      if (!Array.isArray(s.data) || s.data.length <= ACTIVE_CHANNEL_INDEX) return
      receivedRef.current += 1
      bufferRef.current.push(s.data[ACTIVE_CHANNEL_INDEX]!)

      if (bufferRef.current.length >= batchN) {
        flush().catch((e) => setError(e instanceof Error ? e.message : String(e)))
      }
    })
  }, [batchN, ensureBackendReady, flush])

  useEffect(() => {
    const t = window.setInterval(() => {
      setSentSamples(sentRef.current)
      setReceivedSamples(receivedRef.current)
    }, 250)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (!forwarding) return
    const t = window.setInterval(() => {
      flush().catch((e) => setError(e instanceof Error ? e.message : String(e)))
    }, 500)
    return () => window.clearInterval(t)
  }, [flush, forwarding])

  const stopForwarding = useCallback(async () => {
    setForwarding(false)
    subRef.current?.unsubscribe?.()
    subRef.current = null
    try {
      await flush()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      resetBuffers()
    }
  }, [flush, resetBuffers])

  useEffect(() => {
    if (!opts.enabled) {
      stopForwarding().catch(() => {})
      return
    }
  }, [opts.enabled, stopForwarding])

  const state: GanglionBridgeState = useMemo(
    () => ({ supported, connected, forwarding, error, sentSamples, receivedSamples }),
    [supported, connected, forwarding, error, sentSamples, receivedSamples],
  )

  return { ...state, connect, disconnect, startForwarding, stopForwarding }
}
