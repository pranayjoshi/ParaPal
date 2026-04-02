import express from 'express';
import dotenv from 'dotenv';

dotenv.config({ path: ['.env.local', '.env'] });

const app = express();
app.use(express.json());

const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const PORT = 3001;
/** User-facing answer length for /api/chat (TTS-friendly). */
const CHAT_MAX_ANSWER_CHARS = 250;
/** Enough headroom for ~250 Latin chars without mid-token truncation. */
const CHAT_MAX_OUTPUT_TOKENS = 256;

const CHAT_SYSTEM_INSTRUCTION = `You are an AI assistant for someone using a BCI (Brain-Computer Interface). Answer the user's query with a single short summary in plain language.

Rules:
- Your entire reply must be at most ${CHAT_MAX_ANSWER_CHARS} characters (count spaces and punctuation).
- Do not exceed this character limit. If you need to shorten, prefer ending at a full sentence within the limit.
- Never stop mid-sentence because of length; rewrite to fit so the summary reads as complete.`;

function clampAnswerToMaxChars(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > max * 0.5) return cut.slice(0, lastSpace).trimEnd();
  return cut.trimEnd();
}

const PROMPT = `You help someone with ALS type. They enter text character by character.
Given their partial word, suggest a completion that BEGINS WITH those exact letters.
ALWAYS return a word that starts with the prefix - never return a different word.
Prioritize simple task words: turn, help, open, close, call, play, stop, send, show, mute, volume, lights, water, look, every, example.
Return ONLY one word, lowercase, no quotes or punctuation.`;

app.post('/api/recommend', async (req, res) => {
  const { prefix } = req.body;
  if (!prefix || typeof prefix !== 'string') {
    return res.status(400).json({ error: 'prefix required' });
  }

  const key = prefix.toLowerCase().trim();
  if (!key) return res.json({ word: null });

  const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return res.status(500).json({ error: 'VITE_GEMINI_API_KEY not set' });
  }

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: `${PROMPT}\n\nPartial word: "${key}"\nSuggest the best completion.` }],
          }],
          generationConfig: { maxOutputTokens: 20 },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('Gemini API error:', geminiRes.status, errText);
      let errMsg = 'Gemini API failed';
      try {
        const errJson = JSON.parse(errText);
        const apiMsg = errJson?.error?.message;
        if (apiMsg) errMsg = apiMsg;
      } catch {
        // use default
      }
      return res.status(502).json({ error: errMsg, word: null });
    }

    const data = await geminiRes.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    const word = text
      ? text.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '') || null
      : null;

    res.json({ word });
  } catch (err) {
    console.error('Recommend error:', err);
    res.status(500).json({ error: String(err), word: null });
  }
});

app.post('/api/tts', async (req, res) => {
  const { text } = req.body;
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'text required' });
  }

  const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
  if (!ELEVENLABS_API_KEY) {
    return res.status(500).json({ error: 'ELEVENLABS_API_KEY not set' });
  }

  // Sarah (free tier default voice)
  const voiceId = 'EXAVITQu4vr4xnSDxMaL';

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': ELEVENLABS_API_KEY,
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error('ElevenLabs API error:', response.status, errText);
      return res.status(response.status).json({ error: 'ElevenLabs API failed' });
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  } catch (err) {
    console.error('TTS error:', err);
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/chat', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'prompt required' });
  }

  const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return res.status(500).json({ error: 'VITE_GEMINI_API_KEY not set' });
  }

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: `${CHAT_SYSTEM_INSTRUCTION}\n\nUser query:\n${prompt}` }],
          }],
          generationConfig: { maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('Gemini Chat API error:', geminiRes.status, errText);
      return res.status(502).json({ error: 'Gemini API failed' });
    }

    const data = await geminiRes.json();
    console.log("Raw Gemini API response:", JSON.stringify(data, null, 2));
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    const text = raw ? clampAnswerToMaxChars(raw, CHAT_MAX_ANSWER_CHARS) : '';

    res.json({ answer: text || "I'm sorry, I couldn't generate an answer." });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: String(err) });
  }
});

app.listen(PORT, () => {
  console.log(`Recommend API proxy on http://localhost:${PORT}`);
});
