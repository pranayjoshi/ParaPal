import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(express.json());

const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY;
const PORT = 3001;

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

app.listen(PORT, () => {
  console.log(`Recommend API proxy on http://localhost:${PORT}`);
});
