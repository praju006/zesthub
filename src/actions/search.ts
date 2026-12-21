'use server'

import { z } from 'zod'
import { memberCtx } from '@/lib/auth'
import { guarded, unwrap } from '@/lib/action'
import { toOrQuery } from '@/lib/zestbot/query'

/** Cmd+K palette: searches ideas, projects, tasks, hackathons, 3D, games, chat, comments. */
export async function globalSearch(query: string, types?: string[]) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const q = toOrQuery(z.string().trim().min(2).max(100).parse(query))
    if (!q) return []
    return unwrap(await supabase.rpc('search_workspace', { q, entity_types: types ?? null, max_results: 12 })) as {
      entity_type: string; entity_id: string; title: string; href: string; snippet: string; rank: number
    }[]
  })
}
