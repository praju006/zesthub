'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

/** Live unread-notification count for the bell. Pass the server-fetched initial count. */
export function useNotificationCount(userId: string, initial: number, onNew?: (n: { title: string; body: string | null; href: string | null }) => void) {
  const [count, setCount] = useState(initial)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (payload) => {
        setCount((c) => c + 1)
        const n = payload.new as any
        onNew?.({ title: n.title, body: n.body, href: n.href })
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, async () => {
        const { count: c } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
        setCount(c ?? 0)
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  return { count, setCount }
}
