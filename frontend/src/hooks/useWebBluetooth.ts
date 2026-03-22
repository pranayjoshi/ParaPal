import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type WebBleDeviceSummary = {
  id: string
  name: string
  connected: boolean
}

type WebBleState = {
  supported: boolean
  devices: WebBleDeviceSummary[]
  selectedId: string | null
  busy: boolean
  error: string | null
}

function getBt(): Bluetooth | null {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator ? navigator.bluetooth : null
}

function safeName(d: BluetoothDevice): string {
  return d.name?.trim() ? d.name : '(no name)'
}

export function useWebBluetooth() {
  const bt = useMemo(() => getBt(), [])

  const devicesRef = useRef<Map<string, BluetoothDevice>>(new Map())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [version, bumpVersion] = useState(0)
  const refreshSummaries = useCallback(() => bumpVersion((x) => x + 1), [])

  const summaries = useMemo<WebBleDeviceSummary[]>(() => {
    return Array.from(devicesRef.current.values())
      .map((d) => ({ id: d.id, name: safeName(d), connected: !!d.gatt?.connected }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [version])

  const ensureSelected = useCallback(() => {
    if (selectedId && devicesRef.current.has(selectedId)) return
    const first = summaries[0]?.id ?? null
    setSelectedId(first)
  }, [selectedId, summaries])

  useEffect(() => {
    ensureSelected()
  }, [ensureSelected])

  const upsertDevice = useCallback(
    (d: BluetoothDevice) => {
      devicesRef.current.set(d.id, d)
      d.addEventListener('gattserverdisconnected', refreshSummaries)
      refreshSummaries()
      setSelectedId(d.id)
    },
    [refreshSummaries],
  )

  const refreshKnown = useCallback(async () => {
    if (!bt || typeof (bt as any).getDevices !== 'function') return
    setBusy(true)
    setError(null)
    try {
      const known: BluetoothDevice[] = await (bt as any).getDevices()
      for (const d of known) upsertDevice(d)
      refreshSummaries()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
    } finally {
      setBusy(false)
    }
  }, [bt, refreshSummaries, upsertDevice])

  const requestAndSelect = useCallback(
    async (opts?: RequestDeviceOptions) => {
      if (!bt) throw new Error('Web Bluetooth not supported in this browser.')
      setBusy(true)
      setError(null)
      try {
        const device = await bt.requestDevice(
          opts ?? {
            acceptAllDevices: true,
          },
        )
        upsertDevice(device)
        return device
      } finally {
        setBusy(false)
      }
    },
    [bt, upsertDevice],
  )

  const connectSelected = useCallback(async () => {
    if (!selectedId) throw new Error('No BLE device selected.')
    const d = devicesRef.current.get(selectedId)
    if (!d) throw new Error('Selected BLE device not found.')
    if (!d.gatt) throw new Error('Selected BLE device has no GATT server.')
    setBusy(true)
    setError(null)
    try {
      await d.gatt.connect()
      refreshSummaries()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      throw e
    } finally {
      setBusy(false)
    }
  }, [refreshSummaries, selectedId])

  const disconnectSelected = useCallback(() => {
    if (!selectedId) return
    const d = devicesRef.current.get(selectedId)
    if (!d?.gatt?.connected) return
    d.gatt.disconnect()
    refreshSummaries()
  }, [refreshSummaries, selectedId])

  const state: WebBleState = useMemo(
    () => ({
      supported: !!bt,
      devices: summaries,
      selectedId,
      busy,
      error,
    }),
    [bt, busy, error, selectedId, summaries],
  )

  return {
    ...state,
    setSelectedId,
    refreshKnown,
    requestAndSelect,
    connectSelected,
    disconnectSelected,
  }
}

