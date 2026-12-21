import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { systemPrompt } from '@/lib/zestbot/prompt'
import { runTool, type Source } from '@/lib/zestbot/tools'
import { friendlyError, getProviders, type Provider } from '@/lib/zestbot/llm'
import { streamRound } from '@/lib/zestbot/stream'

export const runtime = 'nodejs'
export const maxDuration = 60

import type { Msg } from '@/lib/zestbot/stream'

const MAX_TOOL_ROUNDS = 5

const body = z.object({
  message: z.string().trim().min(1).max(6000),
  conversationId: z.string().uuid().nullish(),
  mode: z.enum(['chat', 'brainstorm']).default('chat'),
})

/**
 * POST { message, conversationId?, mode? }  ->  NDJSON stream of events:
 *   {type:'conversation', id}   {type:'text', delta}   {type:'tool', name}
 *   {type:'sources', items:[{type,id,title,href}]}   {type:'done', messageId}   {type:'error', error}
 */
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Unauthorized', { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('full_name, approved').eq('id', user.id).maybeSingle()
  if (!profile?.approved) return new Response('Forbidden', { status: 403 })

  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return new Response(parsed.error.issues[0].message, { status: 400 })
  const { message, mode } = parsed.data

  let providers: Provider[]
  try {
    providers = getProviders()
  } catch (e) {
    return new Response(e instanceof Error ? e.message : 'ZestBot is not configured', { status: 503 })
  }

  let conversationId = parsed.data.conversationId ?? null
  if (!conversationId) {
    const { data, error } = await supabase.from('bot_conversations').insert({ title: message.slice(0, 60) }).select('id').single()
    if (error) return new Response(error.message, { status: 500 })
    conversationId = data.id
  }

  const { data: past } = await supabase
    .from('bot_messages').select('role, content').eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).limit(12)
  const history: Msg[] = ((past ?? []) as { role: 'user' | 'assistant'; content: string }[])
    .reverse().map((m) => ({ role: m.role, content: m.content }))

  await supabase.from('bot_messages').insert({ conversation_id: conversationId, role: 'user', content: message, mode })

  const encoder = new TextEncoder()
  const useTools = providers[0].tools

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'))
      send({ type: 'conversation', id: conversationId })

      const sources = new Map<string, Source>()
      let answer = ''
      const collect = (out: { sources: Source[] }) => out.sources.forEach((s) => sources.set(s.href, s))
      const ctx = { supabase, userId: user.id }

      try {
        // No-tools mode (small local models): pre-load live workspace data into the prompt instead.
        let context: string | undefined
        if (!useTools) {
          send({ type: 'tool', name: 'workspace' })
          const outs = await Promise.all([
            runTool('search_workspace', { query: message }, ctx),
            runTool('list_projects', {}, ctx),
            runTool('list_ideas', { limit: 10 }, ctx),
            runTool('list_hackathons', { phase: 'upcoming' }, ctx),
            runTool('list_tasks', { assignee: 'me' }, ctx),
            runTool('team_workload', {}, ctx),
          ])
          outs.forEach(collect)
          const labels = ['search_results', 'projects', 'top_ideas', 'upcoming_hackathons', 'my_open_tasks', 'team_workload']
          context = JSON.stringify(Object.fromEntries(outs.map((o, i) => [labels[i], o.result]))).slice(0, 9000)
        }

        const system = systemPrompt({
          userName: profile.full_name ?? 'there', mode, tools: useTools, context,
          today: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }),
        })
        const messages: Msg[] = [{ role: 'system', content: system }, ...history, { role: 'user', content: message }]

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const { content, calls } = await streamRound(providers, messages, useTools, send)
          answer += content
          if (!calls.length) break

          messages.push({
            role: 'assistant',
            content: content || null,
            tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: c.args || '{}' } })),
          })
          for (const c of calls) {
            send({ type: 'tool', name: c.name })
            let input: unknown = {}
            try { input = c.args ? JSON.parse(c.args) : {} } catch { /* model sent bad JSON: run with defaults */ }
            const out = await runTool(c.name, input, ctx)
            collect(out)
            messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out.result).slice(0, 8000) })
          }
        }

        if (!answer.trim()) {
          answer = "I couldn't put an answer together. Try rephrasing, or switch to a larger model in LLM_MODEL."
          send({ type: 'text', delta: answer })
        }

        const items = Array.from(sources.values()).slice(0, 8)
        if (items.length) send({ type: 'sources', items })
        const { data: saved } = await supabase.from('bot_messages')
          .insert({ conversation_id: conversationId, role: 'assistant', content: answer, sources: items, mode })
          .select('id').single()
        await supabase.from('bot_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId)
        send({ type: 'done', messageId: saved?.id ?? null })
      } catch (e) {
        console.error('[zestbot] request failed:', e)
        send({ type: 'error', error: friendlyError(e) })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } })
}