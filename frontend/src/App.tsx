import { useCallback, useEffect, useMemo, useState } from 'react'
import ReactFlow, { Background, Controls, MiniMap, type Edge, type Node, type NodeTypes } from 'reactflow'
import './index.css'
import { api, type DeviceInfo, type Status } from './lib/api'
import { useEmgWs } from './hooks/useEmgWs'
import { useWebBluetooth } from './hooks/useWebBluetooth'
import { useGanglionWebBridge } from './hooks/useGanglionWebBridge'
import { DeviceNode, type DeviceNodeData } from './nodes/DeviceNode'
import { StreamNode, type StreamNodeData } from './nodes/StreamNode'
import { CollectNode, type CollectNodeData } from './nodes/CollectNode'
import { TrainNode, type TrainNodeData } from './nodes/TrainNode'
import { PredictNode, type PredictNodeData } from './nodes/PredictNode'
import { OutputNode, type OutputNodeData } from './nodes/OutputNode'
import { EmgFlowProvider } from './context/EmgFlowContext'

/** Stable reference for React Flow (avoids dev warning #002 when parent re-renders). */
const defaultEdgeOptions = { animated: true as const }

export default function App() {
  const { connected: wsConnected, last: wsLast, liveData } = useEmgWs()
  const webBle = useWebBluetooth()
  const ganglionBridge = useGanglionWebBridge({ enabled: true, sampleRate: 200, batchSamples: 20 })
  const [backendOk, setBackendOk] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [status, setStatus] = useState<Status | null>(null)
  const [selectedBoardId, setSelectedBoardId] = useState(-1)
  const [serialPort, setSerialPort] = useState('')
  const [macAddress, setMacAddress] = useState('')
  const [ipAddress, setIpAddress] = useState('')
  const [ports, setPorts] = useState<string[]>([])
  const [bleDevices, setBleDevices] = useState<{ name: string; address: string; rssi: number | null }[]>([])

  const [windowSize, setWindowSize] = useState(256)
  const [intervalMs, setIntervalMs] = useState(100)

  const [label, setLabel] = useState('rest')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [recordDuration, setRecordDuration] = useState(2.0)
  const [recording, setRecording] = useState(false)
  const [lastRecordedData, setLastRecordedData] = useState<number[][] | null>(null)

  const [modelReady, setModelReady] = useState(false)
  const [modelMeta, setModelMeta] = useState<any>({})
  const [minPerClass, setMinPerClass] = useState(5)

  const showError = useCallback((e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e)
    setError(msg)
  }, [])

  const refreshDevices = useCallback(async () => {
    const ds = await api.devices()
    setDevices(ds)
    if (ds.length > 0 && !ds.some((d) => d.board_id === selectedBoardId)) {
      setSelectedBoardId(ds[0]!.board_id)
    }
  }, [selectedBoardId])

  const refreshStatus = useCallback(async () => {
    const s = await api.status()
    setStatus(s)
  }, [])

  const refreshDataset = useCallback(async () => {
    const d = await api.datasetSummary()
    setCounts(d.counts)
  }, [])

  const refreshModel = useCallback(async () => {
    const m = await api.modelStatus()
    setModelReady(m.ready)
    setModelMeta(m.meta)
  }, [])

  const refreshPorts = useCallback(async () => {
    const p = await api.serialPorts()
    setPorts(p.ports ?? [])
  }, [])

  const doBleScan = useCallback(async () => {
    const res = await api.bleScan(5)
    if (!res.ok) throw new Error(res.error || 'BLE scan failed')
    setBleDevices(res.devices ?? [])
  }, [])

  useEffect(() => {
    const run = async () => {
      try {
        await Promise.all([refreshDevices(), refreshStatus(), refreshDataset(), refreshModel(), refreshPorts()])
        setBackendOk(true)
      } catch (e) {
        setBackendOk(false)
        showError(e)
      }
    }
    run()
  }, [refreshDevices, refreshDataset, refreshModel, refreshPorts, refreshStatus, showError])

  // Suppress a known noisy dev error from ResizeObserver + complex layouts (React Flow / Vite overlay).
  useEffect(() => {
    const handler = (event: ErrorEvent) => {
      if (typeof event.message === 'string' && event.message.includes('ResizeObserver loop')) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    window.addEventListener('error', handler, true)
    return () => window.removeEventListener('error', handler, true)
  }, [])

  const nodeTypes = useMemo<NodeTypes>(
    () => ({
      device: DeviceNode,
      stream: StreamNode,
      collect: CollectNode,
      train: TrainNode,
      predict: PredictNode,
      output: OutputNode,
    }),
    [],
  )

  const onConnect = useCallback(async () => {
    await api.connect({
      board_id: selectedBoardId,
      serial_port: serialPort || undefined,
      mac_address: macAddress || undefined,
      ip_address: ipAddress || undefined,
    })
    await refreshStatus()
  }, [ipAddress, macAddress, refreshStatus, selectedBoardId, serialPort])

  const onConnectAuto = useCallback(async () => {
    await api.connectAuto({ timeout_s: 8 })
    await refreshStatus()
  }, [refreshStatus])

  const onDisconnect = useCallback(async () => {
    await api.disconnect()
    await refreshStatus()
  }, [refreshStatus])

  const onStart = useCallback(async () => {
    await api.streamStart({ window_size: windowSize, interval_s: intervalMs / 1000 })
    await refreshStatus()
  }, [intervalMs, refreshStatus, windowSize])

  const onStop = useCallback(async () => {
    await api.streamStop()
    await refreshStatus()
  }, [refreshStatus])

  const onRecord = useCallback(async () => {
    setRecording(true)
    try {
      const res = await api.datasetRecord({ label, duration_s: recordDuration })
      setCounts(res.counts)
      setLastRecordedData(res.cleaned_data)
    } finally {
      setRecording(false)
    }
  }, [label, recordDuration])

  const onStopRecord = useCallback(() => {
    setRecording(false)
  }, [])

  const onClear = useCallback(async () => {
    await api.datasetClear()
    await refreshDataset()
  }, [refreshDataset])

  const onTrain = useCallback(async () => {
    await api.modelTrain({ min_per_class: minPerClass })
    await refreshModel()
  }, [minPerClass, refreshModel])

  const onPredictCurrent = useCallback(async () => {
    await api.modelPredictCurrent()
  }, [])

  const safe = useCallback(
    (fn: () => Promise<void>) => () => {
      setError(null)
      fn()
        .then(() => setBackendOk(true))
        .catch((e) => {
          setBackendOk(false)
          showError(e)
        })
    },
    [showError],
  )

  const nodes = useMemo(() => {
    const deviceData: DeviceNodeData = {
      devices,
      status,
      selectedBoardId,
      serialPort,
      macAddress,
      ipAddress,
      ports,
      bleDevices,
      webBleSupported: webBle.supported,
      webBleDevices: webBle.devices,
      webBleSelectedId: webBle.selectedId,
      webBleBusy: webBle.busy,
      webBleError: webBle.error,
      onWebBleRefresh: () => void webBle.refreshKnown(),
      onWebBleFind: () => void webBle.requestAndSelect(),
      onWebBlePick: (id) => webBle.setSelectedId(id || null),
      onWebBleConnect: () => void webBle.connectSelected(),
      onWebBleDisconnect: () => webBle.disconnectSelected(),
      onConnectAuto: safe(onConnectAuto),
      ganglionBridgeSupported: ganglionBridge.supported,
      ganglionBridgeConnected: ganglionBridge.connected,
      ganglionBridgeForwarding: ganglionBridge.forwarding,
      ganglionBridgeError: ganglionBridge.error,
      ganglionBridgeSentSamples: ganglionBridge.sentSamples,
      ganglionBridgeReceivedSamples: ganglionBridge.receivedSamples,
      onGanglionBridgeConnect: () => void ganglionBridge.connect(),
      onGanglionBridgeDisconnect: () => ganglionBridge.disconnect(),
      onGanglionBridgeStart: () => void ganglionBridge.startForwarding(),
      onGanglionBridgeStop: () => void ganglionBridge.stopForwarding(),
      onRefreshPorts: safe(refreshPorts),
      onBleScan: safe(doBleScan),
      onPickPort: (v) => setSerialPort(v),
      onPickBle: (addr) => setMacAddress(addr),
      onRefresh: safe(refreshDevices),
      onConnect: safe(onConnect),
      onDisconnect: safe(onDisconnect),
      onChangeSelected: setSelectedBoardId,
      onChangeSerial: setSerialPort,
      onChangeMac: setMacAddress,
      onChangeIp: setIpAddress,
    }

    const streamData: StreamNodeData = {
      wsConnected,
      streaming: !!status?.streaming,
      windowSize,
      intervalMs,
      onChangeWindowSize: setWindowSize,
      onChangeIntervalMs: setIntervalMs,
      onStart: safe(onStart),
      onStop: safe(onStop),
    }

    const collectData: CollectNodeData = {
      label,
      counts,
      recording,
      recordDuration,
      onChangeLabel: setLabel,
      onChangeDuration: setRecordDuration,
      onRecord: safe(onRecord),
      onStopRecord,
      onClear: safe(onClear),
    }

    const trainData: TrainNodeData = {
      ready: modelReady,
      meta: modelMeta,
      minPerClass,
      onChangeMinPerClass: setMinPerClass,
      onTrain: safe(onTrain),
      onRefresh: safe(refreshModel),
    }

    const predictData: PredictNodeData = {
      lastLabel: wsLast?.prediction?.label ?? null,
      lastProbs: wsLast?.prediction?.probs ?? null,
      onPredictCurrent: safe(onPredictCurrent),
    }

    const outData: OutputNodeData = {
      lastTs: wsLast?.ts ?? null,
      sampleRate: wsLast?.sample_rate ?? null,
      channels: wsLast?.channels ?? null,
      windowSize: wsLast?.window_size ?? null,
    }

    const ns: Node[] = [
      { id: 'device', type: 'device', position: { x: 40, y: 60 }, data: deviceData },
      { id: 'stream', type: 'stream', position: { x: 380, y: 60 }, data: streamData },
      { id: 'collect', type: 'collect', position: { x: 720, y: 60 }, data: collectData },
      { id: 'train', type: 'train', position: { x: 1060, y: 60 }, data: trainData },
      { id: 'predict', type: 'predict', position: { x: 1400, y: 60 }, data: predictData },
      { id: 'output', type: 'output', position: { x: 1740, y: 60 }, data: outData },
    ]
    return ns
  }, [
    bleDevices,
    counts,
    devices,
    intervalMs,
    ipAddress,
    label,
    macAddress,
    minPerClass,
    modelMeta,
    modelReady,
    onClear,
    onConnect,
    onDisconnect,
    onPredictCurrent,
    onRecord,
    onStopRecord,
    onStart,
    onStop,
    onTrain,
    refreshDevices,
    refreshPorts,
    refreshModel,
    selectedBoardId,
    serialPort,
    status,
    windowSize,
    wsConnected,
    wsLast,
    ports,
    doBleScan,
    webBle.busy,
    webBle.connectSelected,
    webBle.devices,
    webBle.disconnectSelected,
    webBle.error,
    webBle.refreshKnown,
    webBle.requestAndSelect,
    webBle.selectedId,
    webBle.setSelectedId,
    webBle.supported,
    onConnectAuto,
    ganglionBridge.connected,
    ganglionBridge.connect,
    ganglionBridge.disconnect,
    ganglionBridge.error,
    ganglionBridge.forwarding,
    ganglionBridge.receivedSamples,
    ganglionBridge.sentSamples,
    ganglionBridge.startForwarding,
    ganglionBridge.stopForwarding,
    ganglionBridge.supported,
    recording,
    recordDuration,
  ])

  const edges = useMemo<Edge[]>(
    () => [
      { id: 'e1', source: 'device', target: 'stream' },
      { id: 'e2', source: 'stream', target: 'collect' },
      { id: 'e3', source: 'collect', target: 'train' },
      { id: 'e4', source: 'train', target: 'predict' },
      { id: 'e5', source: 'predict', target: 'output' },
    ],
    [],
  )

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <EmgFlowProvider value={{ liveData, lastRecordedData }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={defaultEdgeOptions}
          fitView
        >
          <Background />
          <MiniMap />
          <Controls />
        </ReactFlow>
      </EmgFlowProvider>
      <div
        style={{
          position: 'fixed',
          left: 12,
          top: 12,
          color: 'white',
          background: backendOk ? 'rgba(0,120,80,0.45)' : 'rgba(160,50,50,0.55)',
          padding: '8px 10px',
          borderRadius: 10,
          fontSize: 12,
          maxWidth: 520,
        }}
      >
        <b>Backend</b>: {backendOk ? 'OK' : 'unreachable / error'}
        {error ? (
          <div style={{ marginTop: 6, opacity: 0.95 }}>
            <b>Error:</b> {error}
          </div>
        ) : null}
      </div>
      <div
        style={{
          position: 'fixed',
          left: 12,
          bottom: 12,
          color: 'white',
          background: 'rgba(0,0,0,0.45)',
          padding: '8px 10px',
          borderRadius: 10,
          fontSize: 12,
        }}
      >
        <b>EMG Flow</b> — connect → stream → record → train → predict
      </div>
    </div>
  )
}
