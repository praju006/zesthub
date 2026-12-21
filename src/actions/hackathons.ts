'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

export async function listHackathons(phase?: 'upcoming' | 'ongoing' | 'past') {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('hackathons_with_status').select('*')
    if (phase) q = q.eq('phase', phase)
    q = phase === 'past' ? q.order('ends_at', { ascending: false }) : q.order('starts_at', { ascending: true, nullsFirst: false })
    return unwrap(await q) as any[]
  })
}

export async function getHackathon(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const [h, participants, ideas] = await Promise.all([
      supabase.from('hackathons_with_status').select('*').eq('id', id).single(),
      supabase.from('hackathon_participants').select('user_id, looking_for, profiles(id, full_name, avatar_url, team_role)').eq('hackathon_id', id),
      supabase.from('ideas_with_votes').select('*, author:author_id(id, full_name, avatar_url)').eq('hackathon_id', id).order('votes', { ascending: false }),
    ])
    return { hackathon: unwrap(h) as any, participants: unwrap(participants) as any[], ideas: unwrap(ideas) as any[] }
  })
}

const checklistItem = z.object({ id: z.string(), text: z.string().max(200), done: z.boolean().default(false) })
const hackathonInput = z.object({
  name: z.string().trim().min(2, 'Hackathon name is required').max(120),
  organizer: z.string().max(100).nullish(),
  description: z.string().max(5000).nullish(),
  mode: z.enum(['online', 'offline', 'hybrid']).default('online'),
  location: z.string().max(120).nullish(),
  theme: z.string().max(200).nullish(),
  prize_pool: z.string().max(80).nullish(),
  starts_at: z.string().nullish(),
  ends_at: z.string().nullish(),
  registration_deadline: z.string().nullish(),
  url: z.string().url().nullish().or(z.literal('')),
  banner_url: z.string().url().nullish().or(z.literal('')),
  submission_url: z.string().url().nullish().or(z.literal('')),
  checklist: z.array(checklistItem).default([]),
  schedule: z.array(z.object({ time: z.string(), title: z.string() })).default([]),
  resources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]),
  result: z.string().max(500).nullish(),
  learnings: z.string().max(5000).nullish(),
})

const blankToNull = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v]))

export async function createHackathon(input: z.input<typeof hackathonInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = blankToNull(hackathonInput.parse(input))
    return unwrap(await supabase.from('hackathons').insert(v).select('id').single()).id as string
  })
}

export async function updateHackathon(id: string, input: Partial<z.input<typeof hackathonInput>>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('hackathons').update(blankToNull(hackathonInput.partial().parse(input))).eq('id', id))
  })
}

export async function toggleParticipation(hackathonId: string, lookingFor?: string) {
  return guarded(async () => {
    const { supabase, user } = await writerCtx()
    const existing = await supabase.from('hackathon_participants').select('user_id')
      .eq('hackathon_id', hackathonId).eq('user_id', user.id).maybeSingle()
    if (existing.data) {
      unwrapOk(await supabase.from('hackathon_participants').delete().eq('hackathon_id', hackathonId).eq('user_id', user.id))
      return false
    }
    unwrapOk(await supabase.from('hackathon_participants').insert({ hackathon_id: hackathonId, user_id: user.id, looking_for: lookingFor ?? null }))
    return true
  })
}

export async function updateChecklist(id: string, checklist: z.input<typeof checklistItem>[]) {
  return updateHackathon(id, { checklist: z.array(checklistItem).parse(checklist) })
}

export async function deleteHackathon(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('hackathons').delete().eq('id', id))
  })
}
