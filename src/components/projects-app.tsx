'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LayoutGrid, List, Plus, Search } from 'lucide-react'
import { Avatar, Badge, EmptyState, PageHeader, StatusBadge } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { btnGhost, btnPrimary, card, input, label } from './styles'
import { useApp } from './app-context'
import { cn, fmtDate } from '@/lib/cn'
import { createProject } from '@/actions/projects'

const STATUSES = ['all', 'planning', 'in_progress', 'in_review', 'delivered', 'on_hold']
const CATS = ['web', '3d', 'game', 'ai', 'design', 'other']

export function ProjectsApp({ initial, members, openNew }: { initial: any[]; members: any[]; openNew?: boolean }) {
  const { me } = useApp()
  const [projects, setProjects] = useState(initial)
  useEffect(() => setProjects(initial), [initial])
  const [view, setView] = useState<'grid' | 'table'>('grid')
  const [status, setStatus] = useState('all')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(!!openNew)

  const shown = useMemo(
    () => projects.filter((p) => (status === 'all' || p.status === status) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))),
    [projects, status, q],
  )

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader
        title="Projects"
        subtitle={`${projects.length} total`}
        actions={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setModal(true)}><Plus size={16} /> New project</button> : undefined}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 md:max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter projects" className={cn(input, 'h-10 pl-9')} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {STATUSES.map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cn('h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium', status === s ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:bg-canvas')}>
              {s === 'all' ? 'All' : label(s)}
            </button>
          ))}
        </div>
        <div className="ml-auto flex rounded-xl border border-line bg-white p-0.5">
          {([['grid', LayoutGrid], ['table', List]] as const).map(([v, Icon]) => (
            <button key={v} onClick={() => setView(v)} aria-label={`${v} view`} aria-pressed={view === v} className={cn('flex h-8 w-9 items-center justify-center rounded-lg', view === v ? 'bg-sky text-ink' : 'text-mute')}>
              <Icon size={16} />
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="No projects found" hint="Create your first project or clear the filters." action={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setModal(true)}>New project</button> : undefined} />
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className={`${card} flex flex-col gap-3 p-5 transition hover:border-sky-deep/30`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-snug">{p.name}</h3>
                <StatusBadge status={p.status} />
              </div>
              <p className="line-clamp-2 min-h-10 text-sm text-mute">{p.description ?? 'No description yet.'}</p>
              <div>
                <div className="mb-1.5 flex justify-between text-xs text-mute"><span>{p.done_tasks}/{p.total_tasks} tasks</span><span>{Math.round(p.progress ?? 0)}%</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#f0f1f3]"><div className="h-full rounded-full bg-sky-deep" style={{ width: `${p.progress ?? 0}%` }} /></div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex -space-x-2">
                  {(p.project_members ?? []).slice(0, 4).map((m: any) => (
                    <Avatar key={m.user_id} name={m.profiles?.full_name} src={m.profiles?.avatar_url} size={26} className="rounded-full ring-2 ring-white" />
                  ))}
                </div>
                <span className="text-xs text-mute">{p.deadline ? `Due ${fmtDate(p.deadline)}` : p.client ?? ''}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs text-mute"><tr><th className="p-4 font-medium">Project</th><th className="p-4 font-medium">Status</th><th className="p-4 font-medium">Category</th><th className="p-4 font-medium">Progress</th><th className="p-4 font-medium">Deadline</th></tr></thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0 hover:bg-canvas">
                  <td className="p-4"><Link href={`/projects/${p.id}`} className="font-medium">{p.name}</Link></td>
                  <td className="p-4"><StatusBadge status={p.status} /></td>
                  <td className="p-4"><Badge tone="blue">{p.category}</Badge></td>
                  <td className="p-4">{Math.round(p.progress ?? 0)}%</td>
                  <td className="p-4 text-mute">{fmtDate(p.deadline)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <NewProject open={modal} onClose={() => setModal(false)} members={members} />
    </div>
  )
}

function NewProject({ open, onClose, members }: { open: boolean; onClose: () => void; members: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', description: '', client: '', category: 'web', deadline: '', tech: '' })
  const [picked, setPicked] = useState<string[]>([])

  return (
    <Modal open={open} onClose={onClose} title="New project" wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          setErr(null)
          start(async () => {
            const r = await createProject({
              name: f.name,
              description: f.description || null,
              client: f.client || null,
              category: f.category as any,
              deadline: f.deadline || null,
              tech_stack: f.tech.split(',').map((t) => t.trim()).filter(Boolean),
              memberIds: picked,
            })
            if (!r.ok) return setErr(r.error)
            toast('Project created')
            onClose()
            router.push(`/projects/${r.data}`)
          })
        }}
      >
        <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Description"><textarea className={cn(input, 'h-24 py-3')} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client"><input className={input} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} /></Field>
          <Field label="Category"><select className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Deadline"><input type="date" className={input} value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></Field>
          <Field label="Tech stack (comma separated)"><input className={input} value={f.tech} onChange={(e) => setF({ ...f, tech: e.target.value })} placeholder="Next.js, Supabase" /></Field>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium">Team</p>
          <div className="flex flex-wrap gap-2">
            {members.filter((m) => m.id !== me.id).map((m) => {
              const on = picked.includes(m.id)
              return (
                <button type="button" key={m.id} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))} className={cn('flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px]', on ? 'border-ink bg-ink text-white' : 'border-line')}>
                  <Avatar name={m.full_name} src={m.avatar_url} size={22} />{m.full_name ?? m.email}
                </button>
              )
            })}
          </div>
        </div>
        {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={pending}>{pending ? 'Creating…' : 'Create project'}</button>
        </div>
      </form>
    </Modal>
  )
}
