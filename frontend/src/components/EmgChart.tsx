import { useRef, useEffect, useMemo } from 'react'

export type EmgChartProps = {
  data: number[][] | null
  width?: number
  height?: number
  title?: string
}

const CHANNEL_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16']

/** Avoid stretching tiny min–max noise to full canvas height (common EMG display artifact). */
function robustMinMax(row: number[], sampleCount: number): { min: number; max: number } {
  const vals: number[] = []
  for (let i = 0; i < sampleCount; i++) {
    const v = row[i]
    if (typeof v === 'number' && Number.isFinite(v)) vals.push(v)
  }
  if (vals.length === 0) return { min: 0, max: 1 }
  vals.sort((a, b) => a - b)
  const n = vals.length
  const iLo = Math.max(0, Math.floor(0.05 * (n - 1)))
  const iHi = Math.min(n - 1, Math.ceil(0.95 * (n - 1)))
  let min = vals[iLo]!
  let max = vals[iHi]!
  if (max <= min) max = min + 1e-9
  const meanAbs = vals.reduce((a, b) => a + Math.abs(b), 0) / n
  const floorSpan = Math.max(meanAbs * 0.1, 1e-6)
  if (max - min < floorSpan) {
    const mid = (min + max) / 2
    min = mid - floorSpan / 2
    max = mid + floorSpan / 2
  }
  return { min, max }
}

export function EmgChart({ data, width = 280, height = 120, title }: EmgChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const { channels, samples, mins, maxs, series } = useMemo(() => {
    if (!data || data.length === 0) {
      return { channels: 0, samples: 0, mins: [], maxs: [], series: null as number[][] | null }
    }
    const rows = data.filter((row): row is number[] => Array.isArray(row) && row.length > 0)
    if (rows.length === 0) {
      return { channels: 0, samples: 0, mins: [], maxs: [], series: null as number[][] | null }
    }
    const ch = rows.length
    const s = Math.min(...rows.map((row) => row.length))
    const mins: number[] = []
    const maxs: number[] = []
    for (let c = 0; c < ch; c++) {
      const row = rows[c]!
      const { min, max } = robustMinMax(row, s)
      mins.push(min)
      maxs.push(max)
    }
    return { channels: ch, samples: s, mins, maxs, series: rows }
  }, [data])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    ctx.fillStyle = '#1e1e2e'
    ctx.fillRect(0, 0, width, height)

    if (!series || channels === 0 || samples === 0) {
      ctx.fillStyle = '#888'
      ctx.font = '12px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('No data', width / 2, height / 2)
      return
    }

    const pad = 4
    const drawW = width - pad * 2
    const drawH = height - pad * 2
    const xDenom = Math.max(1, samples - 1)

    for (let c = 0; c < channels; c++) {
      const color = CHANNEL_COLORS[c % CHANNEL_COLORS.length]!
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.beginPath()
      const row = series[c]
      if (!Array.isArray(row) || row.length < samples) continue
      const min = mins[c]!
      const max = maxs[c]!
      const range = max - min
      for (let i = 0; i < samples; i++) {
        const raw = row[i]
        const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : min
        const x = pad + (i / xDenom) * drawW
        const y = pad + (1 - (v - min) / range) * drawH
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }, [series, channels, samples, mins, maxs, width, height])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {title && <span style={{ fontSize: 11, opacity: 0.7 }}>{title}</span>}
      <canvas
        ref={canvasRef}
        style={{ width, height, borderRadius: 4, background: '#1e1e2e' }}
      />
      {channels > 0 && (
        <span style={{ fontSize: 10, opacity: 0.6 }}>
          {channels} ch × {samples} samples
        </span>
      )}
    </div>
  )
}
