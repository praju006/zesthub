'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { RealtimeChannel } from '@supabase/supabase-js'

export type Participant = { id: string; name: string; avatar: string | null; isHost: boolean; handRaised: boolean }
export type Reaction = { id: string; emoji: string; from: string; at: number }

type Handlers = {
  /** Host broadcasts its camera; guests apply it while `presenting` is on. */
  onHostViewport?: (v: { x: number; y: number; zoom: number }) => void
  /** Opaque document diffs (e.g. tldraw store records). The hook only transports them. */
  onDocUpdate?: (payload: unknown) => void
  /** Someone joined and needs the current document (host should answer with sendDocSnapshot). */
  onSnapshotRequested?: (requesterId: string) => void
  onDocSnapshot?: (snapshot: unknown) => void
  onPresentingChange?: (presenting: boolean) => void
}

/**
 * Realtime room for a whiteboard session (Supabase Realtime, private channel).
 * UI-agnostic: it handles presence (who's here, hand raised), reactions, host "follow me"
 * viewport + presenting flag, and transports document updates for the canvas library
 * (tldraw) to apply. The canvas wiring is added once the whiteboard UI exists.
 */
export function useWhiteboardRoom(
  sessionId: string,
  me: { id: string; name: string; avatar: string | null },
  isHost: boolean,
  handlers: Handlers = {},
) {
  const [participants, setParticipants] = useState<Participant[]>([])
  const [reactions, setReactions] = useState<Reaction[]>([])
  const [presenting, setPresentingState] = useState(false)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const h = useRef(handlers)
  h.current = handlers
  const handRef = useRef(false)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`whiteboard:${sessionId}`, { config: { private: true, presence: { key: me.id }, broadcast: { self: false } } })
    channelRef.current = channel

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<Participant>()
        setParticipants(
          Object.values(state)
            .map((metas) => metas[0])
            .sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.name.localeCompare(b.name)),
        )
      })
      .on('broadcast', { event: 'viewport' }, ({ payload }) => h.current.onHostViewport?.(payload))
      .on('broadcast', { event: 'doc' }, ({ payload }) => h.current.onDocUpdate?.(payload))
      .on('broadcast', { event: 'snapshot-request' }, ({ payload }) => h.current.onSnapshotRequested?.(payload.from))
      .on('broadcast', { event: 'snapshot' }, ({ payload }) => payload.to === me.id && h.current.onDocSnapshot?.(payload.snapshot))
      .on('broadcast', { event: 'presenting' }, ({ payload }) => {
        setPresentingState(payload.presenting)
        h.current.onPresentingChange?.(payload.presenting)
      })
      .on('broadcast', { event: 'reaction' }, ({ payload }) => pushReaction(payload.emoji, payload.from))
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return
        await channel.track({ ...me, isHost, handRaised: false } satisfies Participant)
        if (!isHost) channel.send({ type: 'broadcast', event: 'snapshot-request', payload: { from: me.id } })
      })

    function pushReaction(emoji: string, from: string) {
      const r = { id: crypto.randomUUID(), emoji, from, at: Date.now() }
      setReactions((prev) => [...prev, r])
      setTimeout(() => setReactions((prev) => prev.filter((x) => x.id !== r.id)), 3500)
    }
    ;(channel as any)._pushReaction = pushReaction

    return () => {
      supabase.removeChannel(channel)
      channelRef.current = null
    }
  }, [sessionId, me.id, isHost]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback((event: string, payload: unknown) => {
    channelRef.current?.send({ type: 'broadcast', event, payload })
  }, [])

  return {
    participants,
    reactions,
    presenting,
    sendDocUpdate: useCallback((payload: unknown) => send('doc', payload), [send]),
    sendDocSnapshot: useCallback((to: string, snapshot: unknown) => send('snapshot', { to, snapshot }), [send]),
    /** Host only. Persist with whiteboard.setPresenting too so late joiners see the right state. */
    setPresenting: useCallback((p: boolean) => { setPresentingState(p); send('presenting', { presenting: p }) }, [send]),
    sendViewport: useCallback((v: { x: number; y: number; zoom: number }) => send('viewport', v), [send]),
    sendReaction: useCallback((emoji: string) => {
      send('reaction', { emoji, from: me.id })
      ;(channelRef.current as any)?._pushReaction?.(emoji, me.id)
    }, [send, me.id]),
    toggleHand: useCallback(async () => {
      handRef.current = !handRef.current
      await channelRef.current?.track({ ...me, isHost, handRaised: handRef.current } satisfies Participant)
    }, [me, isHost]),
  }
}
