import 'server-only'
import OpenAI from 'openai'

/**
 * ZestBot talks to ANY OpenAI-compatible chat endpoint, so it can run on free or local models:
 *   - Ollama (local, no limits):   LLM_BASE_URL=http://localhost:11434/v1
 *   - Google AI Studio (free key): LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
 *   - Groq / OpenRouter / Cerebras / any other OpenAI-compatible provider
 * An optional second provider (LLM_FALLBACK_*) is used automatically when the first is
 * rate-limited, down, or unreachable.
 */
export type Provider = {
  name: string
  client: OpenAI
  model: string
  /** false = model can't do function calling; ZestBot pre-loads workspace data instead */
  tools: boolean
}

function build(prefix: 'LLM_' | 'LLM_FALLBACK_', name: string): Provider | null {
  const baseURL = process.env[`${prefix}BASE_URL`]
  if (!baseURL) return null
  const model = process.env[`${prefix}MODEL`]
  if (!model) throw new Error(`${prefix}MODEL is not set`)
  return {
    name,
    model,
    tools: (process.env[`${prefix}TOOLS`] ?? 'on').toLowerCase() !== 'off',
    client: new OpenAI({ baseURL, apiKey: process.env[`${prefix}API_KEY`] || 'not-needed', maxRetries: 0, timeout: 14_000 }),
  }
}

export function getProviders(): Provider[] {
  const list = [build('LLM_', 'primary'), build('LLM_FALLBACK_', 'fallback')].filter((p): p is Provider => !!p)
  if (!list.length) {
    throw new Error('ZestBot is not configured. Set LLM_BASE_URL and LLM_MODEL (see .env.example).')
  }
  const providers: Provider[] = []
  for (const p of list) {
    if (p.client.baseURL.includes('generativelanguage.googleapis.com') && p.model === 'gemini-3.8-flash') {
      providers.push({ ...p, model: 'gemini-3.1-flash-lite' })
    } else providers.push(p)
    if (p.client.baseURL.includes('api.groq.com') && p.model === 'openai/gpt-oss-120b') {
      providers.push({ ...p, model: 'openai/gpt-oss-20b' })
    }
  }
  return providers
}

/** Worth trying the next provider? (rate limit, server error, can't connect) */
export function isRetryable(e: unknown) {
  if (e instanceof OpenAI.APIConnectionError) return true
  const status = (e as { status?: number })?.status
  return [400, 401, 403, 404, 413, 422].includes(status ?? 0) || status === 429 || status === 408 || (typeof status === 'number' && status >= 500)
}

export function friendlyError(e: unknown) {
  const status = (e as { status?: number })?.status
  if (e instanceof OpenAI.APIConnectionError) return 'Cannot reach the AI model. If you use Ollama, make sure it is running (ollama serve).'
  if (status === 429) return 'The free AI quota is used up for now. Try again in a bit, or add a fallback provider.'
  if (status === 401 || status === 403) return 'The AI provider rejected the API key. Check LLM_API_KEY.'
  if (status === 404) return 'The AI model was not found. Check LLM_MODEL (model names change; see your provider\u2019s model list).'
  return 'The model could not complete this request. Try a shorter prompt or retry later.'
}

/** Single non-streaming completion with provider fallback (used for the daily brief). */
export async function completeText(system: string, user: string, maxTokens = 500): Promise<string> {
  let lastErr: unknown
  for (const p of getProviders()) {
    try {
      const res = await p.client.chat.completions.create({
        model: p.model,
        temperature: 0.3,
        max_tokens: maxTokens,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      })
      return res.choices[0]?.message?.content?.trim() ?? ''
    } catch (e) {
      lastErr = e
      if (!isRetryable(e)) break
    }
  }
  throw new Error(friendlyError(lastErr))
}
