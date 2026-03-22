import { useEffect, useRef } from 'react';

import { PREDICTION_POLL_MS } from '../constants/timing';
import { fetchPrediction, isClenchLabel } from '../lib/predictionApi';

const COOLDOWN_MS = 950;
const MIN_CONFIDENCE_PERCENT = 38;

/**
 * Polls {@link fetchPrediction} every {@link PREDICTION_POLL_MS} ms (700).
 * When `label` is **clench** (and confidence passes threshold), runs `onClench` —
 * same behavior as Space (select / toggle) on Home and Query.
 */
export function useClenchTrigger(onClench: () => void, enabled = true) {
  const lastFire = useRef(0);
  const onClenchRef = useRef(onClench);
  onClenchRef.current = onClench;

  useEffect(() => {
    if (!enabled) return;

    const id = window.setInterval(async () => {
      const data = await fetchPrediction();
      if (!data?.ok) return;
      if (!isClenchLabel(data.label)) return;
      const conf = Number(data.confidence_percent ?? 0);
      if (conf < MIN_CONFIDENCE_PERCENT) return;
      const now = Date.now();
      if (now - lastFire.current < COOLDOWN_MS) return;
      lastFire.current = now;
      onClenchRef.current();
    }, PREDICTION_POLL_MS);

    return () => clearInterval(id);
  }, [enabled]);
}
