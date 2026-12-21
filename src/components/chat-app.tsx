'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Hash, Lock, MessageSquare, Paperclip, Pencil, Pin, Plus, SendHorizontal, Smile, Trash2, X, FolderKanban } from 'lucide-react'
import { Avatar, EmptyState, Skeleton } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { useApp } from './app-context'
import { OnlineDot } from './online-dot'
import { btnGhost, btnPrimary, input } from './styles'
import { cn, timeAgo } from '@/lib/cn'
import { useChannelMessages, type ChatAuthor, type ChatMessage } from '@/hooks/use-channel-messages'
import { useTyping } from '@/hooks/use-presence'
import { createClient } from '@/lib/supabase/client'
import {
  createChannel, deleteMessage, editMessage, listMessages, listPinned, listThread, markChannelRead, sendMessage, startDm, toggleReaction, togglePin,
} from '@/actions/chat'
import { createUploadTarget, getSignedUrl } from '@/actions/storage'

type Channel = {
  id: string; name: string; kind: 'public' | 'private' | 'dm' | 'project'; unread: number; dmPartner: { id: string; full_name: string | null; avatar_url: string | null } | null
  description: string | null; memberCount: number
}
const EMOJI = ['👍', '❤️', '🎉', '😂', '👀']
const chName = (c: Channel) => (c.kind === 'dm' ? c.dmPartner?.full_name ?? 'Direct message' : c.name)

export function ChatApp({ channels: initial, members, initialChannel, openNew }: { channels: Channel[]; members: any[]; initialChannel: string | null; openNew: boolean }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [channels, setChannels] = useState(initial)
  useEffect(() => setChannels(initial), [initial])
  const [sel, setSel] = useState<string | null>(initialChannel ?? initial.find((c) => c.kind === 'public')?.id ?? initial[0]?.id ?? null)
  const [mobileOpen, setMobileOpen] = useState(!!initialChannel)
  const [newCh, setNewCh] = useState(openNew)
  const [dm, setDm] = useState(false)

  const channel = channels.find((c) => c.id === sel) ?? null
  const groups = {
    Channels: channels.filter((c) => c.kind === 'public' || c.kind === 'private'),
    Projects: channels.filter((c) => c.kind === 'project'),
    'Direct messages': channels.filter((c) => c.kind === 'dm'),
  }
  const canWrite = me.role !== 'guest'

  const open = (id: string) => {
    setSel(id)
    setMobileOpen(true)
    setChannels((p) => p.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))
  }

  return (
    <div className="flex h-[calc(100dvh-4rem-4rem)] bg-white lg:h-[calc(100dvh-4rem)]">
      <aside className={cn('w-full shrink-0 flex-col border-r border-line md:flex md:w-72', mobileOpen ? 'hidden' : 'flex')}>
        <div className="flex items-center justify-between px-4 py-4">
          <h1 className="text-xl font-semibold">Chat</h1>
          {canWrite && <button onClick={() => setNewCh(true)} aria-label="New channel" className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white"><Plus size={17} /></button>}
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {Object.entries(groups).map(([title, list]) => (
            <div key={title} className="mb-3">
              <div className="flex items-center justify-between px-3 py-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-mute">{title}</span>
                {title === 'Direct messages' && canWrite && <button aria-label="New message" onClick={() => setDm(true)} className="text-mute hover:text-ink"><Plus size={14} /></button>}
              </div>
              {list.length === 0 && <p className="px-3 py-1 text-xs text-mute">None yet</p>}
              {list.map((c) => (
                <button key={c.id} onClick={() => open(c.id)} className={cn('flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm', sel === c.id ? 'bg-sky-soft font-semibold text-sky-deep' : 'hover:bg-canvas', c.unread > 0 && sel !== c.id && 'font-semibold')}>
                  {c.kind === 'dm' ? <OnlineDot id={c.dmPartner?.id ?? ''}><Avatar name={c.dmPartner?.full_name} src={c.dmPartner?.avatar_url} size={22} /></OnlineDot>
                    : c.kind === 'private' ? <Lock size={15} className="shrink-0" /> : c.kind === 'project' ? <FolderKanban size={15} className="shrink-0" /> : <Hash size={15} className="shrink-0" />}
                  <span className="flex-1 truncate">{chName(c)}</span>
                  {c.unread > 0 && sel !== c.id && <span className="rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white">{c.unread}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </aside>

      <section className={cn('min-w-0 flex-1 flex-col', mobileOpen ? 'flex' : 'hidden md:flex')}>
        {channel ? (
          <Conversation key={channel.id} channel={channel} members={members} onBack={() => setMobileOpen(false)} canWrite={canWrite} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6"><EmptyState title="No channels yet" hint="Create a channel to start talking." /></div>
        )}
      </section>

      <NewChannel open={newCh} onClose={() => { setNewCh(false) }} members={members} onCreated={(id) => { setNewCh(false); router.refresh(); setSel(id); setMobileOpen(true) }} />
      <Modal open={dm} onClose={() => setDm(false)} title="New message">
        <ul className="flex flex-col gap-1">
          {members.filter((m) => m.id !== me.id).map((m) => (
            <li key={m.id}>
              <button className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-canvas" onClick={async () => {
                const r = await startDm(m.id)
                if (!r.ok) return toast(r.error, 'error')
                setDm(false); router.refresh(); setSel(r.data); setMobileOpen(true)
              }}>
                <Avatar name={m.full_name} src={m.avatar_url} size={32} />
                <span className="text-sm font-medium">{m.full_name ?? m.email}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  )
}

function Conversation({ channel, members, onBack, canWrite }: { channel: Channel; members: any[]; onBack: () => void; canWrite: boolean }) {
  const toast = useToast()
  const { me } = useApp()
  const [initial, setInitial] = useState<ChatMessage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pinned, setPinned] = useState<ChatMessage[] | null>(null)
  const [thread, setThread] = useState<ChatMessage | null>(null)

  const authors = useMemo(() => Object.fromEntries(members.map((m) => [m.id, { id: m.id, full_name: m.full_name, avatar_url: m.avatar_url } as ChatAuthor])), [members])

  useEffect(() => {
    let live = true
    listMessages(channel.id).then((r) => {
      if (!live) return
      if (r.ok) { setInitial(r.data); markChannelRead(channel.id) } else setError(r.error)
    })
    return () => { live = false }
  }, [channel.id])

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 md:px-5">
        <button onClick={onBack} aria-label="Back" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-canvas md:hidden"><ChevronLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{channel.kind === 'dm' ? '' : '# '}{chName(channel)}</p>
          {channel.description && <p className="truncate text-xs text-mute">{channel.description}</p>}
        </div>
        <button onClick={async () => { const r = await listPinned(channel.id); if (r.ok) setPinned(r.data); else toast(r.error, 'error') }} className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] text-mute hover:bg-canvas"><Pin size={15} /> <span className="hidden sm:inline">Pinned</span></button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        {error ? <div className="flex-1 p-6"><EmptyState title="Couldn't load messages" hint={error} /></div>
          : initial === null ? <div className="flex flex-1 flex-col gap-4 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          : <Messages channel={channel} initial={initial} authors={authors} members={members} canWrite={canWrite} onThread={setThread} />}
        {thread && <Thread parent={thread} channelId={channel.id} onClose={() => setThread(null)} canWrite={canWrite} />}
      </div>
      <Modal open={!!pinned} onClose={() => setPinned(null)} title="Pinned messages">
        {pinned?.length ? pinned.map((m) => <div key={m.id} className="border-b border-line py-3 last:border-0"><p className="text-xs text-mute">{m.author?.full_name} · {timeAgo(m.created_at)}</p><p className="text-sm">{m.body}</p></div>) : <p className="text-sm text-mute">Nothing pinned yet.</p>}
      </Modal>
    </>
  )
}

function Messages({ channel, initial, authors, members, canWrite, onThread }: { channel: Channel; initial: ChatMessage[]; authors: Record<string, ChatAuthor>; members: any[]; canWrite: boolean; onThread: (m: ChatMessage) => void }) {
  const toast = useToast()
  const { me } = useApp()
  const { messages, append, replyCounts } = useChannelMessages(channel.id, initial, authors)
  const meT = useMemo(() => ({ id: me.id, name: me.name }), [me.id, me.name])
  const { typingNames, setTyping } = useTyping(channel.id, meT)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<{ path: string; name: string; type?: string; size?: number }[]>([])
  const [uploading, setUploading] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastTyping = useRef(0)

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages.length])

  const mentionQuery = /(?:^|\s)@(\w*)$/.exec(text)?.[1]
  const mentionList = mentionQuery !== undefined ? members.filter((m) => (m.full_name ?? '').toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 5) : []

  const submit = useCallback(async () => {
    if (!text.trim() && files.length === 0) return
    const mentions = members.filter((m) => m.full_name && text.includes(`@${m.full_name.split(' ')[0]}`)).map((m) => m.id)
    const body = text
    setText(''); setFiles([]); setTyping?.(false)
    const r = await sendMessage({ channelId: channel.id, body, mentions, attachments: files })
    if (!r.ok) { toast(r.error, 'error'); setText(body); return }
    append(r.data)
  }, [text, files, members, channel.id, append, setTyping, toast])

  async function upload(list: FileList | null) {
    if (!list?.length) return
    setUploading(true)
    try {
      const supabase = createClient()
      for (const file of Array.from(list).slice(0, 5)) {
        const t = await createUploadTarget('chat-attachments', file.name, channel.id)
        if (!t.ok) throw new Error(t.error)
        const up = await supabase.storage.from(t.data.bucket).uploadToSignedUrl(t.data.path, t.data.token, file)
        if (up.error) throw new Error(up.error.message)
        setFiles((p) => [...p, { path: t.data.path, name: file.name, type: file.type, size: file.size }])
      }
    } catch (e) { toast((e as Error).message, 'error') } finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-3 py-4 md:px-6">
        {messages.length === 0 && <div className="py-16"><EmptyState title="Say hello" hint="This is the start of the conversation." /></div>}
        {messages.map((m, i) => {
          const prev = messages[i - 1]
          const grouped = prev && prev.author?.id === m.author?.id && +new Date(m.created_at) - +new Date(prev.created_at) < 5 * 60e3
          const mine = m.author?.id === me.id
          const reactions = Object.entries(m.message_reactions.reduce<Record<string, string[]>>((a, r) => ((a[r.emoji] ??= []).push(r.user_id), a), {}))
          const replies = replyCounts[m.id] ?? 0
          if (m.deleted_at) return <p key={m.id} className="px-12 py-1 text-xs italic text-mute">Message deleted</p>
          return (
            <div key={m.id} className={cn('group relative flex gap-3 rounded-xl px-2 py-1 hover:bg-canvas/70', !grouped && 'mt-3')}>
              <div className="w-9 shrink-0">{!grouped && <Avatar name={m.author?.full_name} src={m.author?.avatar_url} size={36} />}</div>
              <div className="min-w-0 flex-1">
                {!grouped && <p className="text-sm"><span className="font-semibold">{m.author?.full_name ?? 'Someone'}</span> <span className="ml-1 text-xs text-mute">{timeAgo(m.created_at)}</span>{m.pinned && <Pin size={11} className="ml-1.5 inline text-sky-deep" />}</p>}
                {editing === m.id ? (
                  <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await editMessage(m.id, editText); if (!r.ok) toast(r.error, 'error'); setEditing(null) }}>
                    <input autoFocus className={cn(input, 'h-9')} value={editText} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                    <button className={cn(btnPrimary, 'h-9')}>Save</button>
                  </form>
                ) : (
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{renderBody(m.body, members)}{m.edited_at && <span className="ml-1 text-[11px] text-mute">(edited)</span>}</p>
                )}
                {m.attachments?.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2">{m.attachments.map((a) => <Attachment key={a.path} a={a} />)}</div>}
                {(reactions.length > 0 || replies > 0) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {reactions.map(([emoji, users]) => (
                      <button key={emoji} onClick={() => toggleReaction(m.id, emoji)} className={cn('flex h-6 items-center gap-1 rounded-full border px-2 text-xs', users.includes(me.id) ? 'border-sky-deep/40 bg-sky-soft' : 'border-line bg-white')}>{emoji} {users.length}</button>
                    ))}
                    {replies > 0 && <button onClick={() => onThread(m)} className="text-xs font-medium text-sky-deep">{replies} {replies === 1 ? 'reply' : 'replies'}</button>}
                  </div>
                )}
              </div>
              {canWrite && editing !== m.id && (
                <div className="absolute -top-3 right-2 hidden items-center rounded-xl border border-line bg-white p-0.5 shadow-sm group-hover:flex">
                  {EMOJI.slice(0, 3).map((e) => <button key={e} onClick={() => toggleReaction(m.id, e)} className="flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-canvas">{e}</button>)}
                  <IconBtn label="Reply in thread" onClick={() => onThread(m)}><MessageSquare size={14} /></IconBtn>
                  <IconBtn label={m.pinned ? 'Unpin' : 'Pin'} onClick={() => togglePin(m.id)}><Pin size={14} /></IconBtn>
                  {mine && <IconBtn label="Edit" onClick={() => { setEditing(m.id); setEditText(m.body) }}><Pencil size={14} /></IconBtn>}
                  {mine && <IconBtn label="Delete" onClick={() => deleteMessage(m.id)}><Trash2 size={14} /></IconBtn>}
                </div>
              )}
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      <div className="px-3 pb-3 md:px-6 md:pb-5">
        <p className="h-5 px-1 text-xs text-mute">{typingNames.length > 0 && `${typingNames.join(', ')} ${typingNames.length > 1 ? 'are' : 'is'} typing…`}</p>
        {canWrite ? (
          <div className="relative rounded-2xl border border-[#d9dce0] bg-white focus-within:border-ink focus-within:ring-2 focus-within:ring-sky">
            {mentionList.length > 0 && (
              <ul className="absolute bottom-full left-0 mb-2 w-60 overflow-hidden rounded-2xl border border-line bg-white p-1 shadow-lg">
                {mentionList.map((m) => (
                  <li key={m.id}><button className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-canvas" onClick={() => setText((t) => t.replace(/@\w*$/, `@${m.full_name.split(' ')[0]} `))}><Avatar name={m.full_name} src={m.avatar_url} size={22} />{m.full_name}</button></li>
                ))}
              </ul>
            )}
            {files.length > 0 && <div className="flex flex-wrap gap-2 px-3 pt-3">{files.map((f) => <span key={f.path} className="flex items-center gap-1.5 rounded-lg bg-sky-soft px-2 py-1 text-xs"><Paperclip size={11} />{f.name}<button aria-label="Remove" onClick={() => setFiles((p) => p.filter((x) => x.path !== f.path))}><X size={12} /></button></span>)}</div>}
            <textarea
              value={text}
              rows={1}
              placeholder={`Message ${channel.kind === 'dm' ? chName(channel) : '#' + chName(channel)}`}
              onChange={(e) => {
                setText(e.target.value)
                if (Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); setTyping?.(true) }
              }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }}
              className="max-h-32 min-h-12 w-full resize-none bg-transparent px-4 py-3.5 text-sm outline-none"
            />
            <div className="flex items-center justify-between px-2 pb-2">
              <div className="flex items-center">
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
                <IconBtn label="Attach file" onClick={() => fileRef.current?.click()}><Paperclip size={17} /></IconBtn>
                <IconBtn label="Add emoji" onClick={() => setText((t) => t + '🙂')}><Smile size={17} /></IconBtn>
                {uploading && <span className="ml-2 text-xs text-mute">Uploading…</span>}
              </div>
              <button onClick={submit} disabled={uploading || (!text.trim() && files.length === 0)} aria-label="Send" className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white disabled:opacity-40"><SendHorizontal size={16} /></button>
            </div>
          </div>
        ) : <p className="rounded-2xl bg-canvas px-4 py-3 text-sm text-mute">Guests can read but not post.</p>}
      </div>
    </div>
  )
}

function renderBody(body: string, members: any[]) {
  const names = members.map((m) => m.full_name?.split(' ')[0]).filter(Boolean) as string[]
  return body.split(/(@\w+)/g).map((part, i) =>
    part.startsWith('@') && names.includes(part.slice(1)) ? <span key={i} className="rounded bg-sky-soft px-1 font-medium text-sky-deep">{part}</span> : part,
  )
}

function IconBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-8 w-8 items-center justify-center rounded-lg text-mute hover:bg-canvas hover:text-ink">{children}</button>
}

function Attachment({ a }: { a: { path: string; name: string } }) {
  const toast = useToast()
  return (
    <button onClick={async () => { const r = await getSignedUrl('chat-attachments', a.path); if (r.ok) window.open(r.data, '_blank', 'noopener'); else toast(r.error, 'error') }} className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-medium hover:bg-canvas">
      <Paperclip size={12} /> {a.name}
    </button>
  )
}

function Thread({ parent, channelId, onClose, canWrite }: { parent: ChatMessage; channelId: string; onClose: () => void; canWrite: boolean }) {
  const toast = useToast()
  const [replies, setReplies] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const load = useCallback(async () => { const r = await listThread(parent.id); if (r.ok) setReplies(r.data.replies) }, [parent.id])
  useEffect(() => { load() }, [load])
  return (
    <aside className="absolute inset-0 z-20 flex flex-col bg-white md:static md:inset-auto md:w-80 md:shrink-0 md:border-l md:border-line">
      <div className="flex h-14 items-center justify-between border-b border-line px-4"><p className="font-semibold">Thread</p><button aria-label="Close thread" onClick={onClose}><X size={18} /></button></div>
      <div className="flex-1 overflow-y-auto p-4">
        {[parent, ...replies].map((m) => (
          <div key={m.id} className="mb-4 flex gap-2.5">
            <Avatar name={m.author?.full_name} src={m.author?.avatar_url} size={28} />
            <div className="min-w-0"><p className="text-[13px] font-semibold">{m.author?.full_name} <span className="font-normal text-mute">{timeAgo(m.created_at)}</span></p><p className="whitespace-pre-wrap break-words text-sm">{m.body}</p></div>
          </div>
        ))}
      </div>
      {canWrite && (
        <form className="flex gap-2 border-t border-line p-3" onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          const r = await sendMessage({ channelId, body: text, parentId: parent.id })
          if (!r.ok) return toast(r.error, 'error')
          setText(''); load()
        }}>
          <input className={cn(input, 'h-10')} value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply…" />
          <button className={cn(btnPrimary, 'h-10 px-3')} aria-label="Send reply"><SendHorizontal size={15} /></button>
        </form>
      )}
    </aside>
  )
}

function NewChannel({ open, onClose, members, onCreated }: { open: boolean; onClose: () => void; members: any[]; onCreated: (id: string) => void }) {
  const toast = useToast()
  const { me } = useApp()
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [priv, setPriv] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="New channel">
      <form className="flex flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault(); setErr(null); setBusy(true)
        const r = await createChannel({ name, description: desc || null, isPrivate: priv, memberIds: priv ? picked : [] })
        setBusy(false)
        if (!r.ok) return setErr(r.error)
        toast('Channel created'); setName(''); setDesc(''); onCreated(r.data)
      }}>
        <Field label="Name"><input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="design-reviews" autoFocus /></Field>
        <Field label="Description"><input className={input} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} /> Private channel</label>
        {priv && <div className="flex flex-wrap gap-2">{members.filter((m) => m.id !== me.id).map((m) => { const on = picked.includes(m.id); return <button type="button" key={m.id} onClick={() => setPicked((p) => on ? p.filter((x) => x !== m.id) : [...p, m.id])} className={cn('rounded-full border px-3 py-1 text-[13px]', on ? 'border-ink bg-ink text-white' : 'border-line')}>{m.full_name ?? m.email}</button> })}</div>}
        {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={onClose}>Cancel</button><button className={btnPrimary} disabled={busy}>Create</button></div>
      </form>
    </Modal>
  )
}
