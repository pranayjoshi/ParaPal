/**
 * Live model prediction from the EMG backend (`GET /api/model/prediction`).
 * Proxied in dev via `vite.config.ts` → FastAPI (e.g. port 8000).
 */

export const PREDICTION_PATH = '/api/model/prediction';

export interface PredictionResponse {
  ok: boolean;
  label: string;
  confidence_percent: number;
  probabilities_percent: Record<string, number>;
}

/** Fetch current prediction; returns `null` if request fails or body is invalid. */
export async function fetchPrediction(): Promise<PredictionResponse | null> {
  try {
    const res = await fetch(PREDICTION_PATH);
    if (!res.ok) return null;
    const data = (await res.json()) as PredictionResponse;
    if (typeof data.ok !== 'boolean' || typeof data.label !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}

/** True when the top class is exactly `clench` (case-insensitive). */
export function isClenchLabel(label: string): boolean {
  return label.trim().toLowerCase() === 'clench';
}
