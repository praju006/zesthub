'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type ChatAuthor = { id: string; full_name: string | null; avatar_url: string | null }
export type ChatMessage = {
  id: string
  channel_id: string
  parent_id: string | null
  body: string
  attachments: { path: string; name: string; type?: string; size?: number }[]
  mentions: string[]
  pinned: boolean
  edited_at: string | null
  deleted_at: string | null
  created_at: string
  author: ChatAuthor | null
  message_reactions: { emoji: string; user_id: string }[]
}

/**
 * Live messages for one channel.
 *  initial:      messages from chat.listMessages (server-fetched)
 *  authorsById:  member directory (profiles.listMembers) used to attach authors to realtime rows
 * Handles inserts, edits/soft-deletes/pins, and reactions. Thread replies bump `replyCounts`.
 */
export function useChannelMessages(channelId: string, initial: ChatMessage[], authorsById: Record<string, ChatAuthor>) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial)
  const [replyCounts, setReplyCounts] = useState<Record<string, number>>({})
  const authors = useRef(authorsById)
  authors.current = authorsById

  useEffect(() => setMessages(initial), [channelId, initial])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`chat:${channelId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` }, (payload) => {
        const row = payload.new as any
        if (row.parent_id) {
          setReplyCounts((c) => ({ ...c, [row.parent_id]: (c[row.parent_id] ?? 0) + 1 }))
          return
        }
        const msg: ChatMessage = { ...row, author: authors.current[row.user_id] ?? null, message_reactions: [] }
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` }, (payload) => {
        const row = payload.new as any
        setMessages((prev) => prev.map((m) => (m.id === row.id ? { ...m, ...row, author: m.author, message_reactions: m.message_reactions } : m)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        const row = (payload.eventType === 'DELETE' ? payload.old : payload.new) as { message_id: string; emoji: string; user_id: string }
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== row.message_id) return m
            const rest = m.message_reactions.filter((r) => !(r.emoji === row.emoji && r.user_id === row.user_id))
            return { ...m, message_reactions: payload.eventType === 'DELETE' ? rest : [...rest, { emoji: row.emoji, user_id: row.user_id }] }
          }),
        )
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [channelId])

  /** Optimistic add (call with the row returned by chat.sendMessage). */
  const append = useCallback((m: ChatMessage) => setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])), [])
  const prepend = useCallback((older: ChatMessage[]) => setMessages((prev) => [...older, ...prev.filter((p) => !older.some((o) => o.id === p.id))]), [])

  return { messages, append, prepend, replyCounts }
}
