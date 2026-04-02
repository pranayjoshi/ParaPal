import { useEffect, useRef } from 'react';

import { PREDICTION_POLL_MS } from '../constants/timing';
import { fetchPrediction, isClenchLabel } from '../lib/predictionApi';

/** Prevents repeated Space-equivalent actions while the model keeps predicting `clench`. */
const COOLDOWN_MS = 950;

/**
 * Polls {@link fetchPrediction} every {@link PREDICTION_POLL_MS} ms.
 * When `label` is **clench**, runs `onClench` — same behavior as Space (select / toggle).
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
      const now = Date.now();
      if (now - lastFire.current < COOLDOWN_MS) return;
      lastFire.current = now;
      onClenchRef.current();
    }, PREDICTION_POLL_MS);

    return () => clearInterval(id);
  }, [enabled]);
}
