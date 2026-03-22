import { useState, useEffect, useRef } from 'react';
import { getWordRecommendation } from '../services/geminiRecommendations';

const DEBOUNCE_MS = 300;

export function useGeminiRecommendation(prefix: string, _sentence: string) {
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!prefix.trim()) {
      setRecommendation(null);
      setLoading(false);
      setError(null);
      return;
    }

    const id = ++requestId.current;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getWordRecommendation(prefix);
        if (requestId.current === id) {
          setRecommendation(result);
          setError(null);
        }
      } catch (err) {
        if (requestId.current === id) {
          setRecommendation(null);
          setError(err instanceof Error ? err.message : 'Suggestion unavailable');
        }
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    };

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(run, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [prefix]);

  return { recommendation, loading, error };
}
