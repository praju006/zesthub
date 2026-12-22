import type OpenAI from 'openai'
import { toOpenAITools } from './tools'
import { isRetryable, type Provider } from './llm'

export type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam
export type Call = { id: string; name: string; args: string }

/** One streamed model turn. Falls back to the next provider if the first fails before emitting text. */
export async function streamRound(providers: Provider[], messages: Msg[], useTools: boolean, send: (o: unknown) => void) {
  let lastErr: unknown
  for (const p of providers) {
    let emitted = false
    try {
      const stream = await p.client.chat.completions.create({
        model: p.model,
        messages,
        stream: true,
        temperature: 0.3,
        max_tokens: 1500,
        ...(useTools ? { tools: toOpenAITools(), tool_choice: 'auto' as const } : {}),
      })
      let content = ''
      const calls = new Map<number, Call>()
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta
        if (delta?.content) {
          content += delta.content
          emitted = true
          send({ type: 'text', delta: delta.content })
        }
        for (const tc of delta?.tool_calls ?? []) {
          const c = calls.get(tc.index) ?? { id: '', name: '', args: '' }
          if (tc.id) c.id = tc.id
          if (tc.function?.name) c.name += tc.function.name
          if (tc.function?.arguments) c.args += tc.function.arguments
          calls.set(tc.index, c)
        }
      }
      const list = [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([i, c]) => ({ ...c, id: c.id || `call_${i}_${Date.now()}` })).filter((c) => c.name)
      if (!content.trim() && !list.length) {
        lastErr = new Error('Empty response')
        continue
      }
      return { content, calls: list }
    } catch (e) {
      console.error(`[zestbot] provider "${p.name}" (${p.model}) failed:`, (e as Error).message, (e as { status?: number }).status ?? '')
      lastErr = e
      if (emitted || !isRetryable(e)) throw e
    }
  }
  throw lastErr
}