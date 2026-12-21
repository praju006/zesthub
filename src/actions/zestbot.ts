'use server'

import { z } from 'zod'
import { memberCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'
import { completeText } from '@/lib/zestbot/llm'

export async function listConversations() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('bot_conversations').select('id, title, updated_at').order('updated_at', { ascending: false }).limit(50)) as any[]
  })
}

export async function getConversation(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('bot_messages').select('id, role, content, sources, mode, feedback, created_at').eq('conversation_id', id).order('created_at')) as any[]
  })
}

export async function renameConversation(id: string, title: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.from('bot_conversations').update({ title: z.string().trim().min(1).max(80).parse(title) }).eq('id', id))
  })
}

export async function deleteConversation(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.from('bot_conversations').delete().eq('id', id))
  })
}

export async function rateBotMessage(id: string, value: 1 | -1 | null) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.from('bot_messages').update({ feedback: value }).eq('id', id))
  })
}

/** Dashboard "ZestBot daily brief": what changed in the last 24h + what's due soon. */
export async function generateDailyBrief() {
  return guarded(async () => {
    const { supabase, profile } = await memberCtx()
    const since = new Date(Date.now() - 864e5).toISOString()
    const soon = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)
    const [activity, due, ideas] = await Promise.all([
      supabase.from('activity_log').select('action, entity_type, title, meta, created_at, actor:actor_id(full_name)').gte('created_at', since).order('created_at', { ascending: false }).limit(60),
      supabase.from('tasks').select('title, status, due_date, assignee:assignee_id(full_name), project:project_id(name)').neq('status', 'done').lte('due_date', soon).order('due_date').limit(25),
      supabase.from('ideas_with_votes').select('title, votes').order('votes', { ascending: false }).limit(3),
    ])
    const data = { last24h: activity.data ?? [], dueSoonOrOverdue: due.data ?? [], topIdeas: ideas.data ?? [] }
    if (!data.last24h.length && !data.dueSoonOrOverdue.length) return 'Quiet day so far: nothing new in the workspace and nothing due in the next 3 days.'

    return completeText(
      `You write a short morning brief for ${profile.full_name ?? 'a teammate'} at Zest Sketchpad. 4-6 bullets max, plain text with "- " bullets, no headings. Lead with what's overdue or due soon, then notable changes, then one top idea. Use only the data given.`,
      JSON.stringify(data),
      500,
    )
  })
}
