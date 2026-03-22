import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'
import { EmgChart } from '../components/EmgChart'
import { useEmgFlowCharts } from '../context/EmgFlowContext'

export type StreamNodeData = {
  wsConnected: boolean
  streaming: boolean
  windowSize: number
  intervalMs: number
  onChangeWindowSize: (v: number) => void
  onChangeIntervalMs: (v: number) => void
  onStart: () => void
  onStop: () => void
}

export function StreamNode({ data }: NodeProps<StreamNodeData>) {
  const { liveData } = useEmgFlowCharts()
  return (
    <>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <NodeShell title="2) Stream">
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            WebSocket: <b>{data.wsConnected ? 'connected' : 'disconnected'}</b>
          </div>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Window size (samples)</span>
            <input
              type="number"
              min={32}
              step={16}
              value={data.windowSize}
              onChange={(e) => data.onChangeWindowSize(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Publish interval (ms)</span>
            <input
              type="number"
              min={20}
              step={10}
              value={data.intervalMs}
              onChange={(e) => data.onChangeIntervalMs(Number(e.target.value))}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={data.onStart}>Start</button>
            <button onClick={data.onStop}>Stop</button>
          </div>
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            Streaming: <b>{data.streaming ? 'yes' : 'no'}</b>
          </div>
          <EmgChart
            data={liveData}
            width={280}
            height={100}
            title="Live stream — Ch3 / index 2 (envelope + smoothing)"
          />
        </div>
      </NodeShell>
    </>
  )
}

