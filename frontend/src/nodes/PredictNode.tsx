import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'

export type PredictNodeData = {
  lastLabel: string | null
  lastProbs: Record<string, number> | null
  onPredictCurrent: () => void
}

export function PredictNode({ data }: NodeProps<PredictNodeData>) {
  const probs = data.lastProbs ? Object.entries(data.lastProbs).sort((a, b) => b[1] - a[1]) : []
  return (
    <>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <NodeShell title="5) Predict">
        <div style={{ display: 'grid', gap: 8 }}>
          <button onClick={data.onPredictCurrent}>Predict current window (HTTP)</button>
          <div style={{ fontSize: 12, opacity: 0.9 }}>
            Live (WS) label: <b>{data.lastLabel ?? '—'}</b>
          </div>
          {probs.length > 0 && (
            <div style={{ fontSize: 12, opacity: 0.85 }}>
              {probs.map(([k, v]) => (
                <div key={k}>
                  <b>{k}</b>: {(v * 100).toFixed(1)}%
                </div>
              ))}
            </div>
          )}
          {probs.length === 0 && (
            <div style={{ fontSize: 11, opacity: 0.65 }}>Train a model to see live class probabilities.</div>
          )}
        </div>
      </NodeShell>
    </>
  )
}
