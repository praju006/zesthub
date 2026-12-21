'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const HOST = 'host:host_id(id, full_name, avatar_url)'

export async function listWhiteboardSessions() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(
      await supabase.from('whiteboard_sessions').select(`id, title, status, presenting, summary, started_at, ended_at, project_id, idea_id, ${HOST}`)
        .order('started_at', { ascending: false }).limit(100),
    ) as any[]
  })
}

export async function getWhiteboardSession(id: string) {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    const s = unwrap(await supabase.from('whiteboard_sessions').select(`*, ${HOST}`).eq('id', id).single()) as any
    return { session: s, isHost: s.host_id === user.id }
  })
}

/** Caller becomes the host. */
export async function createWhiteboardSession(title: string, links: { projectId?: string; ideaId?: string } = {}) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(
      await supabase.from('whiteboard_sessions')
        .insert({ title: z.string().trim().min(2, 'Give the session a title').max(100).parse(title), project_id: links.projectId ?? null, idea_id: links.ideaId ?? null })
        .select('id').single(),
    ).id as string
  })
}

/** Host-only (RLS enforced): toggles "everyone follows my view". */
export async function setPresenting(id: string, presenting: boolean) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('whiteboard_sessions').update({ presenting }).eq('id', id))
  })
}

/** Periodic autosave from the host's browser. `snapshot` is the tldraw store snapshot. */
export async function saveWhiteboardSnapshot(id: string, snapshot: unknown) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('whiteboard_sessions').update({ snapshot: snapshot as any }).eq('id', id))
  })
}

export async function endWhiteboardSession(id: string, snapshot?: unknown, summary?: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(
      await supabase.from('whiteboard_sessions').update({
        status: 'ended', presenting: false, ended_at: new Date().toISOString(),
        ...(snapshot ? { snapshot: snapshot as any } : {}), ...(summary ? { summary } : {}),
      }).eq('id', id),
    )
  })
}

/** "Save summary to project/idea" after a session ends -> adds it as a comment. */
export async function saveSummaryTo(sessionId: string, target: { type: 'project' | 'idea'; id: string }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const s = unwrap(await supabase.from('whiteboard_sessions').select('title, summary').eq('id', sessionId).single()) as any
    if (!s.summary) throw new Error('This session has no summary yet')
    unwrapOk(await supabase.from('comments').insert({ entity_type: target.type, entity_id: target.id, body: `Whiteboard "${s.title}" summary:\n\n${s.summary}` }))
    unwrapOk(await supabase.from('whiteboard_sessions').update(target.type === 'project' ? { project_id: target.id } : { idea_id: target.id }).eq('id', sessionId))
  })
}
