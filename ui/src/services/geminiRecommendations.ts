/**
 * Word recommendation for ALS users - prioritizes task/action words.
 * Uses backend proxy (avoids CORS) + static fallback when API fails.
 */

// Every prefix gets a suggestion - single letters through full words. Prioritizes task words.
const ALS_STATIC_FALLBACK: Record<string, string> = {
  a: 'and', an: 'and', and: 'and',
  b: 'back', ba: 'back', bac: 'back', back: 'back',
  c: 'call', ca: 'call', cal: 'call', call: 'call',
  d: 'do', do: 'do',
  e: 'every', ev: 'every', eve: 'every', ever: 'every', every: 'every',
  ex: 'example', exa: 'example', exam: 'example', examp: 'example', exampl: 'example', example: 'example',
  f: 'for', fo: 'for', for: 'for',
  g: 'get', ge: 'get', get: 'get',
  h: 'help', he: 'help', hel: 'help', help: 'help',
  i: 'is', is: 'is', it: 'it',
  j: 'just', ju: 'just', jus: 'just', just: 'just',
  k: 'know', kn: 'know', kno: 'know', know: 'know',
  l: 'latest', la: 'latest', lat: 'latest', late: 'latest', lates: 'latest', latest: 'latest',
  lu: 'look', loo: 'look', look: 'look',
  m: 'mute', mu: 'mute', mut: 'mute', mute: 'mute',
  n: 'news', ne: 'news', new: 'news', news: 'news',
  no: 'now', now: 'now',
  o: 'on', on: 'on', of: 'off', off: 'off',
  p: 'play', pl: 'play', pla: 'play', play: 'play',
  q: 'quite', qu: 'quite', qui: 'quite', quit: 'quite', quite: 'quite',
  r: 'room', ro: 'room', roo: 'room', room: 'room',
  s: 'stop', st: 'stop', sto: 'stop', stop: 'stop',
  se: 'send', sen: 'send', send: 'send',
  sh: 'show', sho: 'show', show: 'show',
  t: 'turn', tu: 'turn', tur: 'turn', turn: 'turn',
  th: 'the', the: 'the',
  u: 'up', up: 'up',
  v: 'volume', vo: 'volume', vol: 'volume', volu: 'volume', volum: 'volume', volume: 'volume',
  w: 'water', wa: 'water', wat: 'water', wate: 'water', water: 'water',
  x: 'xray', xr: 'xray', xra: 'xray', xray: 'xray',
  ext: 'extra', extr: 'extra', extra: 'extra',
  y: 'yes', ye: 'yes', yes: 'yes',
  z: 'zero', ze: 'zero', zer: 'zero', zero: 'zero',
};

export async function getWordRecommendation(
  prefix: string
): Promise<string | null> {
  if (!prefix.trim()) return null;

  const key = prefix.toLowerCase().trim();

  // Static fallback first (instant, works offline)
  const staticMatch = ALS_STATIC_FALLBACK[key];
  if (staticMatch) return staticMatch;

  // Call backend proxy (avoids CORS - Gemini API blocks browser requests)
  const res = await fetch('/api/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: key }),
  });

  const data = await res.json().catch(() => ({}));
  const word = data?.word ?? null;

  if (!res.ok) {
    const msg = data?.error || `API error ${res.status}`;
    throw new Error(msg);
  }

  return typeof word === 'string' ? word : null;
}
