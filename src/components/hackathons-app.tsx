'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MapPin, Plus, Trophy } from 'lucide-react'
import { Badge, EmptyState, PageHeader } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card, input } from './styles'
import { cn, fmtDate } from '@/lib/cn'
import { createHackathon } from '@/actions/hackathons'

const TONE = { upcoming: 'blue', ongoing: 'green', past: 'grey' } as const

export function HackathonsApp({ initial }: { initial: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [tab, setTab] = useState<'upcoming' | 'ongoing' | 'past'>('upcoming')
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', organizer: '', theme: '', mode: 'online', prize_pool: '', starts_at: '', ends_at: '', url: '' })
  const list = initial.filter((h) => h.phase === tab)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader title="Hackathons" subtitle="Track events, join as a team, keep the learnings."
        actions={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setOpen(true)}><Plus size={16} /> Add hackathon</button> : undefined} />
      <div className="flex gap-1.5">
        {(['upcoming', 'ongoing', 'past'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('h-9 rounded-full border px-4 text-[13px] font-medium capitalize', tab === t ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>
            {t} {initial.filter((h) => h.phase === t).length}
          </button>
        ))}
      </div>
      {list.length === 0 ? <EmptyState title={`No ${tab} hackathons`} hint="Add one to start tracking." /> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((h) => (
            <Link key={h.id} href={`/hackathons/${h.id}`} className={`${card} flex flex-col gap-3 p-5 transition hover:border-sky-deep/30`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-snug">{h.name}</h3>
                <Badge tone={TONE[h.phase as keyof typeof TONE]}>{h.phase}</Badge>
              </div>
              <p className="text-sm text-mute">{h.organizer ?? 'Independent'}{h.theme ? ` · ${h.theme}` : ''}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
                <span>{fmtDate(h.starts_at)} → {fmtDate(h.ends_at)}</span>
                <span className="flex items-center gap-1"><MapPin size={12} />{h.mode}</span>
                {h.prize_pool && <span className="flex items-center gap-1"><Trophy size={12} />{h.prize_pool}</span>}
              </div>
              <p className="text-xs"><span className="font-semibold">{h.participants}</span> joined{h.joined && <Badge tone="green" className="ml-2">You&apos;re in</Badge>}</p>
            </Link>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add hackathon" wide>
        <form className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault(); setErr(null)
          start(async () => {
            const r = await createHackathon({
              name: f.name, organizer: f.organizer || null, theme: f.theme || null, mode: f.mode as any, prize_pool: f.prize_pool || null,
              starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null, ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null, url: f.url || null,
            })
            if (!r.ok) return setErr(r.error)
            toast('Hackathon added'); setOpen(false); router.push(`/hackathons/${r.data}`)
          })
        }}>
          <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Organizer"><input className={input} value={f.organizer} onChange={(e) => setF({ ...f, organizer: e.target.value })} /></Field>
            <Field label="Theme"><input className={input} value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })} /></Field>
            <Field label="Mode"><select className={input} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option>online</option><option>offline</option><option>hybrid</option></select></Field>
            <Field label="Prize pool"><input className={input} value={f.prize_pool} onChange={(e) => setF({ ...f, prize_pool: e.target.value })} /></Field>
            <Field label="Starts"><input type="datetime-local" className={input} value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></Field>
            <Field label="Ends"><input type="datetime-local" className={input} value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></Field>
          </div>
          <Field label="Link"><input className={input} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
          {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button><button className={btnPrimary} disabled={pending}>Add</button></div>
        </form>
      </Modal>
    </div>
  )
}
