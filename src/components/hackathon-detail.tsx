'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ExternalLink, Plus } from 'lucide-react'
import { Avatar, Badge, EmptyState } from './ui'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card, input } from './styles'
import { fmtDate } from '@/lib/cn'
import { toggleParticipation, updateChecklist, updateHackathon } from '@/actions/hackathons'

type Item = { id: string; text: string; done: boolean }

export function HackathonDetail({ hackathon: h, participants, ideas }: { hackathon: any; participants: any[]; ideas: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const canEdit = me.role !== 'guest'
  const [list, setList] = useState<Item[]>(h.checklist ?? [])
  const [text, setText] = useState('')
  const [learn, setLearn] = useState(h.learnings ?? '')
  const [result, setResult] = useState(h.result ?? '')

  async function saveList(next: Item[]) {
    const prev = list
    setList(next)
    const r = await updateChecklist(h.id, next)
    if (!r.ok) { setList(prev); toast(r.error, 'error') }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <Link href="/hackathons" className="mb-3 inline-flex items-center gap-1 text-[13px] text-mute hover:text-ink"><ChevronLeft size={14} /> Hackathons</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5"><h1 className="text-[28px] font-semibold tracking-tight">{h.name}</h1><Badge tone={h.phase === 'ongoing' ? 'green' : h.phase === 'past' ? 'grey' : 'blue'}>{h.phase}</Badge></div>
            <p className="mt-1 text-sm text-mute">{h.organizer ?? 'Independent'} · {fmtDate(h.starts_at)} → {fmtDate(h.ends_at)} · {h.mode}{h.location ? ` · ${h.location}` : ''}{h.prize_pool ? ` · ${h.prize_pool}` : ''}</p>
          </div>
          <div className="flex gap-2">
            {h.url && <a href={h.url} target="_blank" rel="noopener noreferrer" className={btnGhost}><ExternalLink size={15} /> Site</a>}
            {canEdit && <button className={h.joined ? btnGhost : btnPrimary} onClick={async () => { const r = await toggleParticipation(h.id); if (r.ok) { toast(r.data ? 'You joined' : 'You left'); router.refresh() } else toast(r.error, 'error') }}>{h.joined ? 'Leave' : 'Join'}</button>}
          </div>
        </div>
        {h.description && <p className="mt-3 max-w-2xl text-sm text-[#3c4043]">{h.description}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Checklist <span className="font-normal text-mute">{list.filter((i) => i.done).length}/{list.length}</span></h2>
          {list.length === 0 && <p className="text-sm text-mute">Nothing on the list yet.</p>}
          {list.map((i) => (
            <label key={i.id} className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" disabled={!canEdit} checked={i.done} onChange={() => saveList(list.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)))} className="h-4 w-4 accent-black" />
              <span className={i.done ? 'text-mute line-through' : ''}>{i.text}</span>
              {canEdit && <button type="button" className="ml-auto text-xs text-mute hover:text-ink" onClick={() => saveList(list.filter((x) => x.id !== i.id))}>Remove</button>}
            </label>
          ))}
          {canEdit && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; saveList([...list, { id: crypto.randomUUID(), text: text.trim(), done: false }]); setText('') }}>
              <input className={`${input} h-10`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add item" />
              <button className={`${btnPrimary} h-10 px-3`} aria-label="Add"><Plus size={16} /></button>
            </form>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Team <span className="font-normal text-mute">{participants.length}</span></h2>
          {participants.length === 0 ? <p className="text-sm text-mute">Nobody has joined yet.</p> : participants.map((p) => (
            <div key={p.user_id} className="flex items-center gap-2.5 text-sm"><Avatar name={p.profiles?.full_name} src={p.profiles?.avatar_url} size={28} /><span className="font-medium">{p.profiles?.full_name}</span>{p.looking_for && <span className="text-xs text-mute">looking for {p.looking_for}</span>}</div>
          ))}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Ideas for this hackathon</h2>
          {ideas.length === 0 ? <p className="text-sm text-mute">No ideas linked yet.</p> : ideas.map((i) => <div key={i.id} className="flex items-center gap-3 text-sm"><span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-sky-soft text-xs font-semibold text-sky-deep">{i.votes}</span>{i.title}</div>)}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Result &amp; learnings</h2>
          <input className={`${input} h-10`} value={result} onChange={(e) => setResult(e.target.value)} placeholder="Result (e.g. 2nd place)" disabled={!canEdit} />
          <textarea className={`${input} h-28 py-3`} value={learn} onChange={(e) => setLearn(e.target.value)} placeholder="What did we learn?" disabled={!canEdit} />
          {canEdit && <button className={`${btnPrimary} self-end`} onClick={async () => { const r = await updateHackathon(h.id, { result, learnings: learn }); toast(r.ok ? 'Saved' : r.error, r.ok ? 'ok' : 'error') }}>Save</button>}
        </section>
      </div>
    </div>
  )
}
