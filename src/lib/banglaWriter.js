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

// Free-tier models to try in order, fastest good one first. Google retires
// model IDs over time and each model has its own free quota, so when one is
// gone (404), busy (500/503), out of free quota (429) or too slow, the next one
// is tried. GEMINI_MODEL, if set, goes first.
export function modelChain(env = process.env) {
  const list = [env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest']
  return [...new Set(list.map((m) => String(m || '').trim()).filter(Boolean))]
}

export function buildPrompt({ name, description, category }) {
  return [
    'You are a professional English-to-Bangla translator for 3D Verse BD, a 3D printing shop in Sylhet, Bangladesh that delivers nationwide.',
    'Translate the product name and description below into natural, fluent Bangla (standard Bangladeshi Bangla, as a careful shop owner would write for customers).',
    'Rules:',
    '- Be faithful: keep every fact and the meaning of every sentence, in the same order. Do NOT add or drop facts, materials, sizes, uses, guarantees or claims.',
    '- Make it read naturally in Bangla (not word-by-word), with correct grammar and spelling.',
    '- Keep brand names, model names and units as they are (e.g. 3D Verse, PLA, cm).',
    '- Keep medical/dental/anatomy terms correct. Where Bangladeshi students and professionals normally use the English term (e.g. Mandible, Vertebra, Skull, Orthodontist), keep it in English inside the Bangla sentence.',
    '- Write numbers that appear in the English with Bangla digits.',
    '- Keep paragraph breaks. No emoji, no markdown, no hashtags, no headings.',
    '- name_bn: a short Bangla product name.',
    'Return only JSON: {"name_bn": "...", "description_bn": "..."}',
    '',
    `Category: ${String(category || '').slice(0, 80)}`,
    `English name: ${String(name || '').slice(0, 200)}`,
    `English description:\n${String(description || '').slice(0, 4000)}`,
  ].join('\n')
}

const RETRY_NEXT = new Set([400, 404, 429, 500, 502, 503, 504])

// Thinking models are slow for a translation, so ask for the least thinking the
// model allows: Gemini 2.5 takes thinkingBudget 0, Gemini 3 takes
// thinkingLevel "low". Any model that rejects the setting (Google answers a
// plain "Request contains an invalid argument." for some) is asked again with
// no thinking setting at all.
export function thinkingConfigFor(model) {
  if (/gemini-3/i.test(model)) return { thinkingLevel: 'low' }
  if (/gemini-2\.5|flash-latest|flash-lite-latest|pro-latest/i.test(model)) return { thinkingBudget: 0 }
  return null
}

export function requestBody(prompt, thinkingConfig) {
  const generationConfig = { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: 'application/json' }
  if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig
  return JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig })
}

const isKeyError = (status, msg) => status === 400 && /api key|API_KEY/i.test(msg || '')

async function callModel(model, prompt, timeoutMs, withThinking = true) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const thinkingConfig = withThinking ? thinkingConfigFor(model) : null
  try {
    const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey() },
      body: requestBody(prompt, thinkingConfig),
      signal: controller.signal,
      cache: 'no-store',
    })
    const data = await res.json().catch(() => null)
    if (!res.ok && res.status === 400 && thinkingConfig && !isKeyError(res.status, data?.error?.message)) {
      clearTimeout(timer)
      return callModel(model, prompt, timeoutMs, false)
    }
    return { res, data }
  } catch (e) {
    return { timeout: e?.name === 'AbortError', error: e }
  } finally {
    clearTimeout(timer)
  }
}

function parseAnswer(data) {
  const text = (data?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim()
  let out
  try { out = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) } catch { return null }
  const name_bn = String(out?.name_bn || '').trim().slice(0, 200)
  const description_bn = String(out?.description_bn || '').replace(/\r/g, '').trim().slice(0, 6000)
  if (!description_bn || !/[ঀ-৿]/.test(description_bn)) return null
  return { name_bn, description_bn }
}

// perModelMs: how long one model may take; totalMs: the whole request (kept
// under the route's 60 s limit).
export async function writeBangla({ name, description, category }, { perModelMs = 15000, totalMs = 50000 } = {}) {
  if (!banglaWriterConfigured()) return { ok: false, status: 503, error: 'GEMINI_API_KEY is not set on the server. Add the free Google AI Studio key in Vercel (Environment Variables) and redeploy.' }
  const prompt = buildPrompt({ name, description, category })
  const started = Date.now()
  let last = { ok: false, status: 502, error: 'Could not reach Gemini. Please try again.' }
  for (const model of modelChain()) {
    const left = totalMs - (Date.now() - started)
    if (left < 3000) break
    const r = await callModel(model, prompt, Math.min(perModelMs, left))
    if (r.timeout) { last = { ok: false, status: 504, error: 'Gemini is slow right now. Please try again in a moment.' }; continue }
    if (r.error) { last = { ok: false, status: 502, error: 'Could not reach Gemini. Please try again.' }; continue }
    const { res, data } = r
    if (!res.ok) {
      const msg = data?.error?.message || `Gemini error (HTTP ${res.status}).`
      if (isKeyError(res.status, msg)) return { ok: false, status: 502, error: 'The Gemini key on the server is not valid. Make a new free key in Google AI Studio and update GEMINI_API_KEY in Vercel.' }
      if (res.status === 403) return { ok: false, status: 502, error: 'The Gemini key is not allowed to use the Gemini API. Check the key in Google AI Studio.' }
      last = res.status === 429
        ? { ok: false, status: 429, error: 'Free Gemini limit reached for now. Try again in a minute.' }
        : { ok: false, status: 502, error: msg }
      if (RETRY_NEXT.has(res.status)) continue
      return last
    }
    const out = parseAnswer(data)
    if (!out) { last = { ok: false, status: 502, error: 'No Bangla text came back. Please try again.' }; continue }
    return { ok: true, ...out, model }
  }
  return last
}
