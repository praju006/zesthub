'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUp, MessageCircle, Plus, Rocket } from 'lucide-react'
import { Avatar, EmptyState, PageHeader, StatusBadge, Badge } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { btnPrimary, btnGhost, card, input } from './styles'
import { cn } from '@/lib/cn'
import { convertIdeaToProject, createIdea, toggleVote } from '@/actions/ideas'
import { useApp } from './app-context'

const STATUSES = ['all', 'raw', 'exploring', 'validated', 'building', 'shelved'] as const

export function IdeasApp({ initial, openNew }: { initial: any[]; openNew?: boolean }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [ideas, setIdeas] = useState(initial)
  useEffect(() => setIdeas(initial), [initial])
  const [filter, setFilter] = useState<(typeof STATUSES)[number]>('all')
  const [modal, setModal] = useState(!!openNew)
  const [sort, setSort] = useState<'votes' | 'newest'>('votes')

  const shown = useMemo(() => {
    const l = ideas.filter((i) => filter === 'all' || i.status === filter)
    return [...l].sort((a, b) => (sort === 'votes' ? b.votes - a.votes : +new Date(b.created_at) - +new Date(a.created_at)))
  }, [ideas, filter, sort])

  async function vote(id: string) {
    setIdeas((p) => p.map((i) => (i.id === id ? { ...i, voted: !i.voted, votes: i.votes + (i.voted ? -1 : 1) } : i)))
    const r = await toggleVote(id)
    if (!r.ok) {
      toast(r.error, 'error')
      router.refresh()
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        title="Ideas"
        subtitle="Pitch it, vote on it, turn the best ones into projects."
        actions={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setModal(true)}><Plus size={16} /> New idea</button> : undefined}
      />
      <div className="flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={cn('h-9 rounded-full border px-3.5 text-[13px] font-medium capitalize', filter === s ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:bg-canvas')}>
            {s}
          </button>
        ))}
        <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="ml-auto h-9 rounded-xl border border-line bg-white px-3 text-[13px]" aria-label="Sort">
          <option value="votes">Most votes</option>
          <option value="newest">Newest</option>
        </select>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="No ideas here yet" hint="Have a spark? Drop it in and let the team vote." action={<button className={btnPrimary} onClick={() => setModal(true)}>Share an idea</button>} />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((i) => (
            <li key={i.id} className={`${card} flex gap-4 p-4 md:p-5`}>
              <button
                onClick={() => vote(i.id)}
                aria-pressed={i.voted}
                aria-label={i.voted ? 'Remove vote' : 'Vote'}
                className={cn('flex h-16 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border text-sm font-semibold transition', i.voted ? 'border-sky bg-sky text-ink' : 'border-line hover:bg-canvas')}
              >
                <ArrowUp size={16} />
                {i.votes}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{i.title}</h3>
                  <StatusBadge status={i.status} />
                </div>
                {i.pitch && <p className="mt-1 text-sm text-[#3c4043]">{i.pitch}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-mute">
                  <Avatar name={i.author?.full_name} src={i.author?.avatar_url} size={20} />
                  <span>{i.author?.full_name ?? 'Unknown'}</span>
                  <span className="flex items-center gap-1"><MessageCircle size={12} />{i.comment_count ?? 0}</span>
                  {i.effort && <Badge>Effort {i.effort}</Badge>}
                  {(i.tags ?? []).map((t: string) => <Badge key={t} tone="blue">{t}</Badge>)}
                  {me.role !== 'guest' && i.status === 'validated' && (
                    <button
                      className="ml-auto flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 font-medium text-white"
                      onClick={async () => {
                        const r = await convertIdeaToProject(i.id)
                        if (r.ok) { toast('Converted to a project'); router.push(`/projects/${r.data}`) } else toast(r.error, 'error')
                      }}
                    >
                      <Rocket size={12} /> Make project
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <NewIdea open={modal} onClose={() => setModal(false)} onCreated={() => { setModal(false); router.refresh(); router.replace('/ideas') }} onChange={(list) => setIdeas(list)} />
    </div>
  )
}

function NewIdea({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void; onChange: (l: any[]) => void }) {
  const toast = useToast()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ title: '', pitch: '', tags: '', effort: '' })
  return (
    <Modal open={open} onClose={onClose} title="New idea">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          setErr(null)
          start(async () => {
            const r = await createIdea({
              title: f.title,
              pitch: f.pitch || null,
              tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
              effort: (f.effort || null) as any,
            })
            if (!r.ok) return setErr(r.error)
            toast('Idea posted')
            setF({ title: '', pitch: '', tags: '', effort: '' })
            onCreated()
          })
        }}
      >
        <Field label="Title"><input className={input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="A one-line name" autoFocus /></Field>
        <Field label="Pitch"><textarea className={cn(input, 'h-24 py-3')} value={f.pitch} onChange={(e) => setF({ ...f, pitch: e.target.value })} maxLength={500} placeholder="Why is this worth building?" /></Field>
        <Field label="Tags (comma separated)"><input className={input} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="ai, 3d, hackathon" /></Field>
        <Field label="Effort">
          <select className={input} value={f.effort} onChange={(e) => setF({ ...f, effort: e.target.value })}>
            <option value="">Not sure</option>
            <option value="S">Small</option><option value="M">Medium</option><option value="L">Large</option>
          </select>
        </Field>
        {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={pending}>{pending ? 'Posting…' : 'Post idea'}</button>
        </div>
      </form>
    </Modal>
  )
}
