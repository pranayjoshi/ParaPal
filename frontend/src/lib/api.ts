export type DeviceInfo = {
  name: string
  board_id: number
  serial_port: string | null
  mac_address: string | null
  ip_address: string | null
  is_connected: boolean
}

export type Status = {
  connected: boolean
  device:
    | null
    | {
        name: string
        board_id: number
        serial_port: string | null
        mac_address: string | null
        ip_address: string | null
      }
  streaming: boolean
  sample_rate: number
  emg_channels: number[]
  /** 0-based electrode used in the pipeline (e.g. 2 = Ch3 on Ganglion) */
  emg_active_channel_index?: number
  emg_channels_in_pipeline?: number
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const txt = await res.text()
    // Vite proxy can return plain "Internal Server Error" when backend is down.
    // FastAPI returns JSON like {"detail":"..."} for 4xx/5xx; surface it if present.
    try {
      const parsed = JSON.parse(txt) as any
      if (parsed && typeof parsed.detail === 'string') throw new Error(parsed.detail)
      // 422 validation errors: {"detail":[{loc,msg,type,...}, ...]}
      if (parsed && Array.isArray(parsed.detail) && parsed.detail.length > 0) {
        const first = parsed.detail[0]
        if (first && typeof first.msg === 'string') throw new Error(first.msg)
      }
    } catch {
      // ignore
    }
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

export const api = {
  devices: async () => json<DeviceInfo[]>(await fetch('/api/devices')),
  status: async () => json<Status>(await fetch('/api/status')),
  connect: async (req: {
    name?: string
    board_id: number
    serial_port?: string
    mac_address?: string
    ip_address?: string
  }) =>
    json<{ ok: boolean }>(
      await fetch('/api/connect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req),
      }),
    ),
  connectAuto: async (req?: { timeout_s?: number }) =>
    json<{ ok: boolean; picked?: { name: string; address: string } }>(
      await fetch('/api/connect/auto', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req ?? {}),
      }),
    ),
  disconnect: async () =>
    json<{ ok: boolean }>(
      await fetch('/api/disconnect', {
        method: 'POST',
      }),
    ),
  streamStart: async (req?: { window_size?: number; interval_s?: number }) =>
    json<{ ok: boolean; publishing: boolean }>(
      await fetch('/api/stream/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req ?? {}),
      }),
    ),
  streamStop: async () =>
    json<{ ok: boolean; publishing: boolean }>(
      await fetch('/api/stream/stop', {
        method: 'POST',
      }),
    ),
  datasetSummary: async () =>
    json<{ counts: Record<string, number>; total: number }>(await fetch('/api/dataset/summary')),
  datasetClear: async () =>
    json<{ ok: boolean }>(
      await fetch('/api/dataset/clear', {
        method: 'POST',
      }),
    ),
  datasetSnapshot: async (req: { label: string; window_size?: number }) =>
    json<{ ok: boolean; counts: Record<string, number> }>(
      await fetch('/api/dataset/snapshot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req),
      }),
    ),
  datasetRecord: async (req: { label: string; duration_s?: number }) =>
    json<{
      ok: boolean
      counts: Record<string, number>
      sample_rate: number
      duration_s: number
      samples: number
      channels: number
      cleaned_data: number[][]
    }>(
      await fetch('/api/dataset/record', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req),
      }),
    ),
  modelStatus: async () => json<{ ready: boolean; meta: any }>(await fetch('/api/model/status')),
  modelTrain: async (req?: { min_per_class?: number }) =>
    json<{ ok: boolean; meta: any }>(
      await fetch('/api/model/train', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req ?? {}),
      }),
    ),
  modelPredictCurrent: async () =>
    json<{ ok: boolean; prediction: { label: string; probs: Record<string, number> } }>(
      await fetch('/api/model/predict_current', {
        method: 'POST',
      }),
    ),
  /** GET — label + confidence % + per-class % (same requirements as predict_current) */
  modelPrediction: async () =>
    json<{
      ok: boolean
      label: string
      confidence_percent: number
      probabilities_percent: Record<string, number>
    }>(await fetch('/api/model/prediction')),
  serialPorts: async () => json<{ ports: string[] }>(await fetch('/api/hardware/serial_ports')),
  bleScan: async (timeout_s = 5) =>
    json<{ ok: boolean; error?: string; devices: { name: string; address: string; rssi: number | null }[] }>(
      await fetch(`/api/hardware/ble_scan?timeout_s=${encodeURIComponent(timeout_s)}`),
    ),
  ingestEmg: async (req: { sample_rate: number; data: number[][] }) =>
    json<{ ok: boolean; channels: number; samples: number }>(
      await fetch('/api/ingest/emg', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req),
      }),
    ),
}

