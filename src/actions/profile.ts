'use server'

import { z } from 'zod'
import { memberCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

export async function getMe() {
  return guarded(async () => (await memberCtx()).profile)
}

const update = z.object({
  full_name: z.string().trim().min(2).max(80).optional(),
  team_role: z.string().trim().max(40).nullish(),
  skills: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  bio: z.string().max(300).nullish(),
  avatar_url: z.string().url().nullish(),
})

export async function updateProfile(input: z.input<typeof update>) {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    const v = update.parse(input)
    unwrapOk(await supabase.from('profiles').update(v).eq('id', user.id))
  })
}

/** Directory for @mentions, assignee pickers, team page. */
export async function listMembers() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(
      await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url, role, team_role, skills, bio, last_seen_at')
        .eq('approved', true)
        .order('full_name'),
    )
  })
}
