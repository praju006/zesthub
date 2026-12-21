'use server'

import { memberCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

export async function listNotifications(opts: { unreadOnly?: boolean; limit?: number } = {}) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('notifications').select('*, actor:actor_id(id, full_name, avatar_url)').order('created_at', { ascending: false }).limit(Math.min(opts.limit ?? 50, 100))
    if (opts.unreadOnly) q = q.is('read_at', null)
    return unwrap(await q) as any[]
  })
}

export async function unreadNotificationCount() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
    if (error) throw new Error(error.message)
    return count ?? 0
  })
}

export async function markNotificationRead(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id))
  })
}

export async function markAllNotificationsRead() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.rpc('mark_all_notifications_read'))
  })
}
