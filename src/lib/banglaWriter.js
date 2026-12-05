// SERVER ONLY. Writes a natural Bangla product name + description from the
// English text, using Google Gemini (free tier). The key stays server-side.
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

// Accept the usual names Google's docs use for the same free AI Studio key.
function apiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GOOGLE_API_KEY || ''
}

export function banglaWriterConfigured() {
  return Boolean(apiKey())
}

// Free-tier models to try in order. Google retires model IDs over time, and each
// model has its own free quota, so when one is gone (404), busy (503) or out of
// free quota (429) the next one is tried. GEMINI_MODEL, if set, goes first.
export function modelChain(env = process.env) {
  const list = [env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite']
  return [...new Set(list.map((m) => String(m || '').trim()).filter(Boolean))]
}

export function buildPrompt({ name, description, category }) {
  return [
    'You write product text for 3D Verse BD, a 3D printing shop in Sylhet, Bangladesh that delivers nationwide.',
    'Rewrite the product below in natural, warm, easy Bangla the way a Bangladeshi shop owner would write it for customers.',
    'Rules:',
    '- Write it as fresh Bangla copy, not a word-by-word translation; it must read like a real person wrote it.',
    '- Keep every fact from the English. Do NOT add facts, materials, sizes, uses, guarantees or claims that are not in the English.',
    '- Keep medical/anatomy terms correct. Where Bangladeshi students normally use the English term (e.g. Mandible, Vertebra, Skull), keep it in English inside the Bangla sentence.',
    '- Use Bangla digits only for prices or numbers that appear in the English.',
    '- No emoji, no markdown, no hashtags, no headings. Short paragraphs separated by a blank line are fine.',
    '- name_bn: a short Bangla product name (keep brand/model names as they are).',
    'Return only JSON: {"name_bn": "...", "description_bn": "..."}',
    '',
    `Category: ${String(category || '').slice(0, 80)}`,
    `English name: ${String(name || '').slice(0, 200)}`,
    `English description:\n${String(description || '').slice(0, 4000)}`,
  ].join('\n')
}

const RETRY_NEXT = new Set([404, 429, 500, 503])

export async function writeBangla({ name, description, category }, { timeoutMs = 30000 } = {}) {
  if (!banglaWriterConfigured()) return { ok: false, status: 503, error: 'GEMINI_API_KEY is not set on the server. Add the free Google AI Studio key in Vercel (Environment Variables) and redeploy.' }
  const prompt = buildPrompt({ name, description, category })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let last = { ok: false, status: 502, error: 'Could not reach Gemini.' }
  try {
    for (const model of modelChain()) {
      const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey() },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
        }),
        signal: controller.signal,
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        const msg = data?.error?.message || `Gemini error (HTTP ${res.status}).`
        if (res.status === 400 && /api key|API_KEY/i.test(msg)) return { ok: false, status: 502, error: 'The Gemini key on the server is not valid. Make a new free key in Google AI Studio and update GEMINI_API_KEY in Vercel.' }
        if (res.status === 403) return { ok: false, status: 502, error: 'The Gemini key is not allowed to use the Gemini API. Check the key in Google AI Studio.' }
        last = res.status === 429
          ? { ok: false, status: 429, error: 'Free Gemini limit reached for now. Try again in a minute.' }
          : { ok: false, status: 502, error: msg }
        if (RETRY_NEXT.has(res.status)) continue
        return last
      }
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
      let out
      try { out = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) } catch { return { ok: false, status: 502, error: 'Gemini returned an unexpected answer. Please try again.' } }
      const name_bn = String(out?.name_bn || '').trim().slice(0, 200)
      const description_bn = String(out?.description_bn || '').replace(/\r/g, '').trim().slice(0, 6000)
      if (!description_bn || !/[ঀ-৿]/.test(description_bn)) return { ok: false, status: 502, error: 'No Bangla text came back. Please try again.' }
      return { ok: true, name_bn, description_bn, model }
    }
    return last
  } catch (e) {
    return { ok: false, status: 504, error: e?.name === 'AbortError' ? 'Gemini took too long. Please try again.' : 'Could not reach Gemini.' }
  } finally {
    clearTimeout(timer)
  }
}
