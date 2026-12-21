'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Gamepad2, Plus } from 'lucide-react'
import { Avatar, Badge, EmptyState, PageHeader } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card, input } from './styles'
import { createGame } from '@/actions/games'

export const STAGES = ['concept', 'prototype', 'alpha', 'beta', 'released']
export const STAGE_TONE: Record<string, any> = { concept: 'grey', prototype: 'blue', alpha: 'amber', beta: 'purple', released: 'green' }

export function GamesApp({ initial }: { initial: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', engine: 'Unity', genre: '', stage: 'concept', pitch: '' })

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader title="Game Dev" subtitle="Games in progress, builds, bugs and playtests."
        actions={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setOpen(true)}><Plus size={16} /> New game</button> : undefined} />
      {initial.length === 0 ? <EmptyState title="No games yet" hint="Start with a concept and a one-line pitch." /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {initial.map((g) => (
            <Link key={g.id} href={`/game/${g.id}`} className={`${card} flex flex-col gap-3 p-5 transition hover:border-sky-deep/30`}>
              <div className="flex items-start justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-soft text-sky-deep"><Gamepad2 size={20} /></span><Badge tone={STAGE_TONE[g.stage]}>{g.stage}</Badge></div>
              <div><h3 className="font-semibold">{g.name}</h3><p className="text-xs text-mute">{[g.engine, g.genre].filter(Boolean).join(' · ')}</p></div>
              {g.pitch && <p className="line-clamp-2 text-sm text-[#3c4043]">{g.pitch}</p>}
              <div className="mt-auto flex items-center gap-2 text-xs text-mute"><Avatar name={g.owner?.full_name} src={g.owner?.avatar_url} size={20} />{g.owner?.full_name}</div>
            </Link>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New game">
        <form className="flex flex-col gap-4" onSubmit={async (e) => {
          e.preventDefault(); setErr(null)
          const r = await createGame({ name: f.name, engine: f.engine || null, genre: f.genre || null, stage: f.stage as any, pitch: f.pitch || null })
          if (!r.ok) return setErr(r.error)
          toast('Game created'); setOpen(false); router.push(`/game/${r.data}`)
        }}>
          <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Engine"><input className={input} value={f.engine} onChange={(e) => setF({ ...f, engine: e.target.value })} /></Field>
            <Field label="Genre"><input className={input} value={f.genre} onChange={(e) => setF({ ...f, genre: e.target.value })} /></Field>
            <Field label="Stage"><select className={input} value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          </div>
          <Field label="Pitch"><textarea className={`${input} h-24 py-3`} value={f.pitch} onChange={(e) => setF({ ...f, pitch: e.target.value })} /></Field>
          {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button><button className={btnPrimary}>Create</button></div>
        </form>
      </Modal>
    </div>
  )
}
