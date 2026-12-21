'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type PresenceUser = { id: string; name: string; avatar: string | null; status?: string }

/**
 * Workspace-wide "who's online". Mount once in the app shell.
 * Uses a *private* Realtime channel (authorized by the members-only policy in the migration).
 */
export function useWorkspacePresence(me: PresenceUser | null) {
  const [online, setOnline] = useState<PresenceUser[]>([])

  useEffect(() => {
    if (!me) return
    const supabase = createClient()
    const channel = supabase.channel('workspace:presence', { config: { private: true, presence: { key: me.id } } })
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceUser>()
        setOnline(Object.values(state).map((metas) => metas[0]))
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await channel.track(me)
      })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [me?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const onlineIds = useMemo(() => new Set(online.map((u) => u.id)), [online])
  return { online, onlineIds }
}

/** Typing indicator for a chat channel (broadcast, nothing is stored). */
export function useTyping(channelId: string, me: { id: string; name: string } | null) {
  const [typing, setTyping] = useState<Record<string, { name: string; at: number }>>({})
  const [sender, setSender] = useState<((typing: boolean) => void) | null>(null)

  useEffect(() => {
    if (!me) return
    const supabase = createClient()
    const channel = supabase.channel(`typing:${channelId}`, { config: { private: true, broadcast: { self: false } } })
    channel
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        setTyping((t) => {
          const next = { ...t }
          if (payload.typing) next[payload.id] = { name: payload.name, at: Date.now() }
          else delete next[payload.id]
          return next
        })
      })
      .subscribe()
    setSender(() => (isTyping: boolean) => {
      channel.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, name: me.name, typing: isTyping } })
    })
    const sweep = setInterval(() => setTyping((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => Date.now() - v.at < 4000))), 1500)
    return () => {
      clearInterval(sweep)
      supabase.removeChannel(channel)
    }
  }, [channelId, me?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  return { typingNames: Object.values(typing).map((t) => t.name), setTyping: sender }
}
