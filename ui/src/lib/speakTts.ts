/**
 * Speak via ElevenLabs (`POST /api/tts`). If the request fails or the browser
 * blocks `HTMLAudioElement.play()` (common after `await fetch` — user activation
 * is lost), falls back to the Web Speech API so the line is still heard.
 */
export async function speakWithTtsFallback(text: string): Promise<void> {
  const tryBrowserSpeech = (): Promise<void> =>
    new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        reject(new Error('Speech synthesis not available'));
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.onend = () => resolve();
      u.onerror = (e) => {
        if (!e.error || e.error === 'interrupted' || e.error === 'canceled') {
          resolve();
        } else {
          reject(new Error(`Speech synthesis failed: ${e.error}`));
        }
      };
      window.speechSynthesis.speak(u);
    });

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const cleanup = () => URL.revokeObjectURL(url);

    audio.addEventListener('ended', cleanup, { once: true });
    audio.addEventListener(
      'error',
      () => {
        cleanup();
        void tryBrowserSpeech();
      },
      { once: true }
    );

    try {
      await audio.play();
    } catch {
      cleanup();
      await tryBrowserSpeech();
    }
  } catch {
    await tryBrowserSpeech();
  }
}
