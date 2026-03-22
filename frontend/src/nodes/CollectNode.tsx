import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'
import { EmgChart } from '../components/EmgChart'
import { useEmgFlowCharts } from '../context/EmgFlowContext'

export type CollectNodeData = {
  label: string
  counts: Record<string, number>
  recording: boolean
  recordDuration: number
  onChangeLabel: (v: string) => void
  onChangeDuration: (v: number) => void
  onRecord: () => void
  onStopRecord: () => void
  onClear: () => void
}

export function CollectNode({ data }: NodeProps<CollectNodeData>) {
  const { lastRecordedData } = useEmgFlowCharts()
  const entries = Object.entries(data.counts).sort((a, b) => b[1] - a[1])
  return (
    <>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <NodeShell title="3) Collect labeled samples">
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Label</span>
            <input value={data.label} onChange={(e) => data.onChangeLabel(e.target.value)} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Duration (sec)</span>
            <input
              type="number"
              min={0.5}
              max={10}
              step={0.5}
              value={data.recordDuration}
              onChange={(e) => data.onChangeDuration(Number(e.target.value))}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            {data.recording ? (
              <button onClick={data.onStopRecord} style={{ background: '#ef4444' }}>
                Stop Recording
              </button>
            ) : (
              <button onClick={data.onRecord} style={{ background: '#10b981' }}>
                Record
              </button>
            )}
            <button onClick={data.onClear}>Clear dataset</button>
          </div>
          {data.recording && (
            <div style={{ fontSize: 12, color: '#f59e0b' }}>Recording... ({data.recordDuration}s)</div>
          )}
          <EmgChart data={lastRecordedData} width={280} height={100} title="Last recorded (envelope)" />
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            {entries.length === 0 ? (
              <div>No recordings yet.</div>
            ) : (
              <div>
                {entries.map(([k, v]) => (
                  <div key={k}>
                    <b>{k}</b>: {v}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </NodeShell>
    </>
  )
}

