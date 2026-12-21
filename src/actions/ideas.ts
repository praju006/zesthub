'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'
import { cleanSearch } from '@/lib/utils'

const status = z.enum(['raw', 'exploring', 'validated', 'building', 'shelved'])
const SELECT = '*, author:author_id(id, full_name, avatar_url)'

export async function listIdeas(
  f: { status?: z.infer<typeof status>; tag?: string; q?: string; sort?: 'votes' | 'newest'; hackathonId?: string } = {},
) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('ideas_with_votes').select(SELECT)
    if (f.status) q = q.eq('status', status.parse(f.status))
    if (f.tag) q = q.contains('tags', [f.tag])
    if (f.hackathonId) q = q.eq('hackathon_id', f.hackathonId)
    if (f.q && cleanSearch(f.q)) {
      const s = cleanSearch(f.q)
      q = q.or(`title.ilike.%${s}%,pitch.ilike.%${s}%`)
    }
    q = f.sort === 'newest' ? q.order('created_at', { ascending: false }) : q.order('votes', { ascending: false }).order('created_at', { ascending: false })
    return unwrap(await q) as any[]
  })
}

export async function getIdea(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('ideas_with_votes').select(SELECT).eq('id', id).single()) as any
  })
}

const ideaInput = z.object({
  title: z.string().trim().min(3, 'Give the idea a title').max(120),
  pitch: z.string().max(500).nullish(),
  problem: z.string().max(3000).nullish(),
  solution: z.string().max(3000).nullish(),
  target_users: z.string().max(500).nullish(),
  tech_needed: z.string().max(500).nullish(),
  effort: z.enum(['S', 'M', 'L']).nullish(),
  tags: z.array(z.string().trim().min(1).max(24)).max(10).default([]),
  pros: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  cons: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  hackathon_id: z.string().uuid().nullish(),
})

export async function createIdea(input: z.input<typeof ideaInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(await supabase.from('ideas').insert(ideaInput.parse(input)).select('id').single()).id as string
  })
}

export async function updateIdea(id: string, input: Partial<z.input<typeof ideaInput>>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('ideas').update(ideaInput.partial().parse(input)).eq('id', id))
  })
}

export async function setIdeaStatus(id: string, s: z.infer<typeof status>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('ideas').update({ status: status.parse(s) }).eq('id', id))
  })
}

export async function toggleVote(ideaId: string) {
  return guarded(async () => {
    const { supabase, user } = await writerCtx()
    const existing = await supabase.from('idea_votes').select('idea_id').eq('idea_id', ideaId).eq('user_id', user.id).maybeSingle()
    if (existing.data) {
      unwrapOk(await supabase.from('idea_votes').delete().eq('idea_id', ideaId).eq('user_id', user.id))
      return false
    }
    unwrapOk(await supabase.from('idea_votes').insert({ idea_id: ideaId }))
    return true
  })
}

export async function convertIdeaToProject(ideaId: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(await supabase.rpc('convert_idea_to_project', { p_idea: ideaId })) as string
  })
}

export async function deleteIdea(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('ideas').delete().eq('id', id))
  })
}
