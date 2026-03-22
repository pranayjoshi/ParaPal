import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'

export type OutputNodeData = {
  lastTs: number | null
  sampleRate: number | null
  channels: number | null
  windowSize: number | null
}

export function OutputNode({ data }: NodeProps<OutputNodeData>) {
  return (
    <>
      <Handle type="target" position={Position.Left} />
      <NodeShell title="Output">
        <div style={{ fontSize: 12, opacity: 0.85, display: 'grid', gap: 4 }}>
          <div>
            Last packet: <b>{data.lastTs ? new Date(data.lastTs * 1000).toLocaleTimeString() : '-'}</b>
          </div>
          <div>
            Sample rate: <b>{data.sampleRate ?? '-'}</b>
          </div>
          <div>
            Channels: <b>{data.channels ?? '-'}</b>
          </div>
          <div>
            Window size: <b>{data.windowSize ?? '-'}</b>
          </div>
        </div>
      </NodeShell>
    </>
  )
}

