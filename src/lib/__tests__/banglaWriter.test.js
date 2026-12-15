// @vitest-environment node
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { writeBangla, buildPrompt, modelChain, thinkingConfigFor } from '@/lib/banglaWriter'

let reply, sent
beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key'
  delete process.env.GEMINI_MODEL
  reply = { status: 200, body: { candidates: [{ content: { parts: [{ text: '{"name_bn":"ম্যান্ডিবল মডেল","description_bn":"৩ডি প্রিন্ট করা Mandible মডেল, পড়ার জন্য একদম উপযোগী।"}' }] } }] } }
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    sent = { url: String(url), headers: init.headers, body: JSON.parse(init.body) }
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('Bangla description writer (Gemini)', () => {
  it('returns Bangla name and description; key stays in a header', async () => {
    const r = await writeBangla({ name: 'Mandible', description: '3D printed mandible model for study.', category: 'Medical' })
    expect(r).toEqual({ ok: true, name_bn: 'ম্যান্ডিবল মডেল', description_bn: '৩ডি প্রিন্ট করা Mandible মডেল, পড়ার জন্য একদম উপযোগী।', model: 'gemini-2.5-flash' })
    expect(sent.url).toContain('/models/gemini-2.5-flash:generateContent')
    // fast: no "thinking" delay, low temperature for a faithful translation
    expect(sent.body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 })
    expect(sent.body.generationConfig.temperature).toBeLessThanOrEqual(0.4)
    expect(sent.url).not.toContain('test-key')
    expect(sent.headers['x-goog-api-key']).toBe('test-key')
    expect(sent.body.generationConfig.responseMimeType).toBe('application/json')
  })
  it('falls back to the next free model when one is retired, busy or out of quota', async () => {
    const seen = []
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const m = String(url).match(/models\/([^:]+):/)[1]
      seen.push(m)
      if (m === 'gemini-2.5-flash') return new Response(JSON.stringify({ error: { message: 'not found' } }), { status: 404 })
      if (m === 'gemini-flash-latest') return new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 429 })
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }))
    const r = await writeBangla({ description: '3D printed mandible model for study.' })
    expect(r.ok).toBe(true)
    expect(r.model).toBe('gemini-2.5-flash-lite')
    expect(seen).toEqual(['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'])
  })
  it('GEMINI_MODEL goes first; other key names work; bad key is reported plainly', async () => {
    expect(modelChain({ GEMINI_MODEL: 'gemini-x' })[0]).toBe('gemini-x')
    delete process.env.GEMINI_API_KEY
    process.env.GOOGLE_API_KEY = 'g'
    expect((await writeBangla({ description: '3D printed mandible model.' })).ok).toBe(true)
    expect(sent.headers['x-goog-api-key']).toBe('g')
    delete process.env.GOOGLE_API_KEY
    process.env.GEMINI_API_KEY = 'bad'
    reply = { status: 400, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } }
    expect((await writeBangla({ description: '3D printed mandible model.' })).error).toMatch(/not valid/)
  })
  it('a model that is too slow is dropped and the next one answers', async () => {
    const seen = []
    vi.stubGlobal('fetch', vi.fn((url, init) => {
      const m = String(url).match(/models\/([^:]+):/)[1]
      seen.push(m)
      if (m === 'gemini-2.5-flash') {
        return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
      }
      return Promise.resolve(new Response(JSON.stringify(reply.body), { status: 200 }))
    }))
    const t0 = Date.now()
    const r = await writeBangla({ description: '3D printed mandible model for study.' }, { perModelMs: 150, totalMs: 10000 })
    expect(r.ok).toBe(true)
    expect(r.model).toBe('gemini-flash-latest')
    expect(seen).toEqual(['gemini-2.5-flash', 'gemini-flash-latest'])
    expect(Date.now() - t0).toBeLessThan(2000)
  })
  it('a model that refuses the no-thinking setting is asked again without it', async () => {
    const bodies = []
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const b = JSON.parse(init.body); bodies.push(b)
      if (b.generationConfig.thinkingConfig) return new Response(JSON.stringify({ error: { message: 'Thinking budget is not supported for this model.' } }), { status: 400 })
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }))
    const r = await writeBangla({ description: '3D printed mandible model for study.' })
    expect(r.ok).toBe(true)
    expect(bodies.length).toBe(2)
    expect(bodies[1].generationConfig.thinkingConfig).toBeUndefined()
  })
  it('a plain "invalid argument" answer (seen live) is retried without the thinking setting', async () => {
    const bodies = []
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const b = JSON.parse(init.body); bodies.push(b)
      if (b.generationConfig.thinkingConfig) return new Response(JSON.stringify({ error: { code: 400, message: 'Request contains an invalid argument.', status: 'INVALID_ARGUMENT' } }), { status: 400 })
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }))
    const r = await writeBangla({ description: '3D printed molar tooth pen holder.' })
    expect(r.ok).toBe(true)
    expect(bodies.length).toBe(2)
    expect(bodies[1].generationConfig.thinkingConfig).toBeUndefined()
  })
  it('a model that still answers 400 hands over to the next model', async () => {
    const seen = []
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const model = decodeURIComponent(String(url).split('/models/')[1].split(':')[0]); seen.push(model)
      if (model === 'gemini-2.5-flash') return new Response(JSON.stringify({ error: { message: 'Request contains an invalid argument.' } }), { status: 400 })
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }))
    const r = await writeBangla({ description: '3D printed molar tooth pen holder.' })
    expect(r.ok).toBe(true)
    expect(r.model).toBe('gemini-flash-latest')
    expect(seen).toEqual(['gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-flash-latest'])
  })
  it('asks each model family for little thinking in its own way', () => {
    expect(thinkingConfigFor('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 })
    expect(thinkingConfigFor('gemini-3-flash-preview')).toEqual({ thinkingLevel: 'low' })
    expect(thinkingConfigFor('gemini-2.0-flash')).toBeNull()
  })
  it('when every model times out, the message is plain', async () => {
    vi.stubGlobal('fetch', vi.fn((url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))))
    const r = await writeBangla({ description: '3D printed mandible model for study.' }, { perModelMs: 50, totalMs: 10000 })
    expect(r.ok).toBe(false)
    expect(r.status).toBe(504)
    expect(r.error).toMatch(/slow right now/)
  })
  it('prompt forbids invented facts and keeps the English text', () => {
    const p = buildPrompt({ name: 'Skull', description: 'Life size skull.', category: 'Medical' })
    expect(p).toMatch(/Do NOT add or drop facts/)
    expect(p).toMatch(/faithful/)
    expect(p).toContain('Life size skull.')
  })
  it('clear errors: missing key, rate limit, non-Bangla answer', async () => {
    delete process.env.GEMINI_API_KEY
    expect((await writeBangla({ description: 'x x x x x x' })).error).toMatch(/GEMINI_API_KEY/)
    process.env.GEMINI_API_KEY = 'k'
    reply = { status: 429, body: { error: { message: 'quota' } } }
    expect((await writeBangla({ description: 'x x x x x x' })).error).toMatch(/limit/)
    reply = { status: 200, body: { candidates: [{ content: { parts: [{ text: '{"name_bn":"x","description_bn":"English only"}' }] } }] } }
    expect((await writeBangla({ description: 'x x x x x x' })).ok).toBe(false)
  })
})
