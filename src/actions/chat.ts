'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const AUTHOR = 'author:user_id(id, full_name, avatar_url)'
const MESSAGE_SELECT = `id, channel_id, parent_id, body, attachments, mentions, pinned, edited_at, deleted_at, created_at, ${AUTHOR}, message_reactions(emoji, user_id)`

/** Sidebar data: public/private/project channels + DMs (with partner) + unread counts. */
export async function listChannels() {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    const [channelsRes, unreadRes] = await Promise.all([
      supabase
        .from('channels')
        .select('id, name, slug, description, kind, project_id, created_at, channel_members(user_id, profiles(id, full_name, avatar_url))')
        .order('name'),
      supabase.rpc('unread_counts'),
    ])
    const channels = unwrap(channelsRes) as any[]
    const unread = new Map<string, number>(
      (unwrap(unreadRes) as { channel_id: string; unread: number }[]).map((u) => [u.channel_id, Number(u.unread)]),
    )
    return channels.map((c) => {
      const members = (c.channel_members ?? []) as any[]
      return {
        id: c.id as string,
        name: c.name as string,
        slug: c.slug as string | null,
        description: c.description as string | null,
        kind: c.kind as 'public' | 'private' | 'dm' | 'project',
        projectId: c.project_id as string | null,
        unread: unread.get(c.id) ?? 0,
        dmPartner: c.kind === 'dm' ? (members.find((m) => m.user_id !== user.id)?.profiles ?? null) : null,
        memberCount: members.length,
      }
    })
  })
}

const channelInput = z.object({
  name: z.string().trim().min(1).max(40),
  description: z.string().max(200).nullish(),
  isPrivate: z.boolean().default(false),
  memberIds: z.array(z.string().uuid()).default([]),
})

export async function createChannel(input: z.input<typeof channelInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = channelInput.parse(input)
    const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const ch = unwrap(
      await supabase
        .from('channels')
        .insert({
          name: slug || v.name,
          slug: `${slug || 'channel'}-${Math.random().toString(36).slice(2, 6)}`,
          description: v.description ?? null,
          kind: v.isPrivate ? 'private' : 'public',
        })
        .select('id')
        .single(),
    )
    if (v.memberIds.length) {
      unwrapOk(await supabase.from('channel_members').insert(v.memberIds.map((user_id) => ({ channel_id: ch.id, user_id }))))
    }
    return ch.id as string
  })
}

export async function addChannelMember(channelId: string, userId: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('channel_members').insert({ channel_id: channelId, user_id: userId }))
  })
}

export async function startDm(userId: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(await supabase.rpc('get_or_create_dm', { other: userId })) as string
  })
}

/** Newest-first page of top-level messages; pass `before` (created_at ISO) to paginate. */
export async function listMessages(channelId: string, opts: { before?: string; limit?: number } = {}) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('messages').select(MESSAGE_SELECT).eq('channel_id', channelId).is('parent_id', null)
      .order('created_at', { ascending: false }).limit(Math.min(opts.limit ?? 50, 100))
    if (opts.before) q = q.lt('created_at', opts.before)
    const rows = unwrap(await q) as any[]
    return rows.reverse()
  })
}

export async function listThread(parentId: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const [parent, replies] = await Promise.all([
      supabase.from('messages').select(MESSAGE_SELECT).eq('id', parentId).single(),
      supabase.from('messages').select(MESSAGE_SELECT).eq('parent_id', parentId).order('created_at'),
    ])
    return { parent: unwrap(parent) as any, replies: unwrap(replies) as any[] }
  })
}

export async function listPinned(channelId: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(
      await supabase.from('messages').select(MESSAGE_SELECT).eq('channel_id', channelId).eq('pinned', true).is('deleted_at', null)
        .order('created_at', { ascending: false }),
    ) as any[]
  })
}

const sendInput = z.object({
  channelId: z.string().uuid(),
  body: z.string().max(8000).default(''),
  parentId: z.string().uuid().nullish(),
  mentions: z.array(z.string().uuid()).max(30).default([]),
  attachments: z
    .array(z.object({ path: z.string(), name: z.string(), type: z.string().optional(), size: z.number().optional() }))
    .max(10)
    .default([]),
})

export async function sendMessage(input: z.input<typeof sendInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = sendInput.parse(input)
    if (!v.body.trim() && v.attachments.length === 0) throw new Error('Message is empty')
    return unwrap(
      await supabase
        .from('messages')
        .insert({
          channel_id: v.channelId,
          body: v.body.trim(),
          parent_id: v.parentId ?? null,
          mentions: v.mentions,
          attachments: v.attachments,
        })
        .select(MESSAGE_SELECT)
        .single(),
    ) as any
  })
}

export async function editMessage(id: string, body: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const text = z.string().trim().min(1).max(8000).parse(body)
    unwrapOk(await supabase.from('messages').update({ body: text, edited_at: new Date().toISOString() }).eq('id', id))
  })
}

/** Soft delete (keeps thread structure). */
export async function deleteMessage(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('messages').update({ deleted_at: new Date().toISOString(), body: '' }).eq('id', id))
  })
}

export async function toggleReaction(messageId: string, emoji: string) {
  return guarded(async () => {
    const { supabase, user } = await writerCtx()
    const e = z.string().min(1).max(16).parse(emoji)
    const existing = await supabase.from('message_reactions').select('message_id')
      .eq('message_id', messageId).eq('user_id', user.id).eq('emoji', e).maybeSingle()
    if (existing.data) {
      unwrapOk(await supabase.from('message_reactions').delete().eq('message_id', messageId).eq('user_id', user.id).eq('emoji', e))
      return false
    }
    unwrapOk(await supabase.from('message_reactions').insert({ message_id: messageId, emoji: e }))
    return true
  })
}

export async function togglePin(messageId: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(await supabase.rpc('toggle_pin', { p_message: messageId })) as boolean
  })
}

export async function markChannelRead(channelId: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.rpc('mark_channel_read', { p_channel: channelId }))
  })
}

export async function searchMessages(query: string, channelId?: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const q = z.string().trim().min(2).max(100).parse(query)
    let req = supabase.from('messages').select(MESSAGE_SELECT).is('deleted_at', null)
      .textSearch('body', q, { type: 'websearch', config: 'english' }).order('created_at', { ascending: false }).limit(30)
    if (channelId) req = req.eq('channel_id', channelId)
    return unwrap(await req) as any[]
  })
}
