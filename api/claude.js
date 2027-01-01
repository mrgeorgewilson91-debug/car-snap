// Car Snap server function (Vercel). Holds your Anthropic API key and calls Claude.
// Environment variables (set them in Vercel > Project > Settings > Environment Variables):
//   ANTHROPIC_API_KEY  required. Your key from console.anthropic.com
//   ACCESS_CODE        optional. If set, users must type this code before Car Snap works.
//   CLAUDE_MODEL       optional. Defaults to claude-sonnet-5-5.
//   HOURLY_LIMIT       optional. Max requests per visitor per hour (default 40).

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const HOURLY_LIMIT = Number(process.env.HOURLY_LIMIT) || 40;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const hits = new Map(); // best-effort, per server instance

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > HOURLY_LIMIT;
}

function parseJson(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch {}
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch {} }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return undefined;
}

async function callClaude(body) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Server is missing ANTHROPIC_API_KEY' });

  const code = process.env.ACCESS_CODE;
  if (code && req.headers['x-access-code'] !== code) return res.status(401).json({ error: 'Access code required' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ error: 'Too many requests, try later' });

  const { prompt, image, webSearch } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 20000) {
    return res.status(400).json({ error: 'Bad prompt' });
  }

  const content = [];
  if (image) {
    if (!IMAGE_TYPES.includes(image.media_type) || typeof image.data !== 'string') {
      return res.status(413).json({ error: 'Unsupported image', code: 'image_rejected' });
    }
    if (image.data.length > 4_000_000) return res.status(413).json({ error: 'Image too large', code: 'image_rejected' });
    content.push({ type: 'image', source: { type: 'base64', media_type: image.media_type, data: image.data } });
  }
  content.push({ type: 'text', text: prompt });

  const messages = [{ role: 'user', content }];
  const body = { model: MODEL, max_tokens: 6000, messages };
  if (webSearch) {
    body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5, user_location: { type: 'approximate', country: 'GB' } }];
  }

  try {
    let result;
    for (let round = 0; round < 4; round++) {
      result = await callClaude(body);
      if (result.status !== 200) break;
      if (result.data.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: result.data.content });
    }
    const { status, data } = result;
    if (status !== 200) {
      const msg = data?.error?.message || 'Claude API error';
      if (status === 429 || status === 529) return res.status(429).json({ error: msg });
      if (/credit|billing/i.test(msg)) return res.status(402).json({ error: msg, code: 'out_of_credit' });
      return res.status(502).json({ error: msg, code: 'upstream_error' });
    }
    if (data.stop_reason === 'refusal') return res.status(422).json({ error: 'Refused', code: 'refused' });

    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    const json = parseJson(text);
    if (json === undefined) return res.status(502).json({ error: 'Could not read Claude reply', code: 'invalid_json' });
    return res.status(200).json({ json });
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach Claude', code: 'upstream_error' });
  }
}
