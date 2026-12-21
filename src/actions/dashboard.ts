'use server'

import { memberCtx } from '@/lib/auth'
import { guarded, unwrap } from '@/lib/action'

async function count(q: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const { count, error } = await q
  if (error) throw new Error(error.message)
  return count ?? 0
}

export async function getDashboard() {
  return guarded(async () => {
    const { supabase, user, profile } = await memberCtx()
    const today = new Date().toISOString().slice(0, 10)
    const weekAhead = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)
    const head = { count: 'exact' as const, head: true }

    const [activeProjects, openIdeas, upcomingHackathons, dueThisWeek, myTasks, activity, deadlines, topIdeas, nextHackathon, online] =
      await Promise.all([
        count(supabase.from('projects').select('id', head).in('status', ['planning', 'in_progress', 'in_review'])),
        count(supabase.from('ideas').select('id', head).in('status', ['raw', 'exploring', 'validated'])),
        count(supabase.from('hackathons_with_status').select('id', head).eq('phase', 'upcoming')),
        count(supabase.from('tasks').select('id', head).eq('assignee_id', user.id).neq('status', 'done').gte('due_date', today).lte('due_date', weekAhead)),
        supabase.from('tasks').select('*, project:project_id(id, name), game:game_id(id, name)').eq('assignee_id', user.id).neq('status', 'done')
          .order('due_date', { ascending: true, nullsFirst: false }).limit(8),
        supabase.from('activity_log').select('*, actor:actor_id(id, full_name, avatar_url)').order('created_at', { ascending: false }).limit(15),
        supabase.from('projects').select('id, name, deadline, status').not('deadline', 'is', null).gte('deadline', today)
          .neq('status', 'delivered').order('deadline').limit(6),
        supabase.from('ideas_with_votes').select('id, title, votes, status, tags').in('status', ['raw', 'exploring', 'validated']).order('votes', { ascending: false }).limit(5),
        supabase.from('hackathons_with_status').select('*').eq('phase', 'upcoming').order('starts_at').limit(1).maybeSingle(),
        supabase.from('profiles').select('id, full_name, avatar_url').eq('approved', true).gte('last_seen_at', new Date(Date.now() - 5 * 60e3).toISOString()),
      ])

    return {
      greetingName: profile.full_name?.split(' ')[0] ?? 'there',
      stats: { activeProjects, openIdeas, upcomingHackathons, dueThisWeek },
      myTasks: unwrap(myTasks) as any[],
      activity: unwrap(activity) as any[],
      deadlines: unwrap(deadlines) as any[],
      topIdeas: unwrap(topIdeas) as any[],
      nextHackathon: (nextHackathon.data ?? null) as any,
      recentlyActive: (online.data ?? []) as any[],
    }
  })
}

/** Call periodically (e.g. every 2 min) from the app shell so "online now" works. */
export async function touchPresence() {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    await supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', user.id)
  })
}
