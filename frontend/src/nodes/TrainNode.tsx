import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'

export type TrainNodeData = {
  ready: boolean
  meta: any
  minPerClass: number
  onChangeMinPerClass: (v: number) => void
  onTrain: () => void
  onRefresh: () => void
}

export function TrainNode({ data }: NodeProps<TrainNodeData>) {
  return (
    <>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <NodeShell title="4) Train">
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            Model: <b>{data.ready ? 'ready' : 'not trained'}</b>
          </div>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Min snaps / class</span>
            <input
              type="number"
              min={1}
              step={1}
              value={data.minPerClass}
              onChange={(e) => data.onChangeMinPerClass(Number(e.target.value))}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={data.onTrain}>Train now</button>
            <button onClick={data.onRefresh}>Refresh</button>
          </div>
          <pre
            style={{
              fontSize: 11,
              opacity: 0.85,
              padding: 8,
              background: 'rgba(255,255,255,0.06)',
              borderRadius: 8,
              maxHeight: 140,
              overflow: 'auto',
            }}
          >
            {JSON.stringify(data.meta ?? {}, null, 2)}
          </pre>
        </div>
      </NodeShell>
    </>
  )
}

