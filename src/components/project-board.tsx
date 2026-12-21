'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Avatar, Badge } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, input, STATUS_TONE, label } from './styles'
import { cn, fmtDate } from '@/lib/cn'
import { createTask, deleteTask, moveTask, updateTask } from '@/actions/tasks'

const COLS = ['todo', 'in_progress', 'review', 'done'] as const
type Col = (typeof COLS)[number]
const PRIORITY = ['low', 'medium', 'high', 'urgent']

export function ProjectBoard({ projectId, gameId, initial, members }: { projectId?: string; gameId?: string; initial: any[]; members: any[] }) {
  const toast = useToast()
  const { me } = useApp()
  const canEdit = me.role !== 'guest'
  const [tasks, setTasks] = useState(initial)
  useEffect(() => setTasks(initial), [initial])
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<Col | null>(null)
  const [edit, setEdit] = useState<any | 'new' | null>(null)
  const [newStatus, setNewStatus] = useState<Col>('todo')
  const [mobileCol, setMobileCol] = useState<Col>('todo')

  const byCol = useMemo(() => {
    const m: Record<Col, any[]> = { todo: [], in_progress: [], review: [], done: [] }
    for (const t of tasks) (m[t.status as Col] ?? m.todo).push(t)
    for (const c of COLS) m[c].sort((a, b) => a.position - b.position)
    return m
  }, [tasks])

  async function drop(col: Col, beforeId?: string) {
    const id = dragId
    setDragId(null)
    setOver(null)
    if (!id || !canEdit) return
    const task = tasks.find((t) => t.id === id)
    if (!task) return
    const list = byCol[col].filter((t) => t.id !== id)
    const idx = beforeId ? list.findIndex((t) => t.id === beforeId) : list.length
    const prev = list[idx - 1]?.position ?? null // "after" = previous item's position
    const next = list[idx]?.position ?? null // "before" = next item's position
    const pos = prev != null && next != null ? (prev + next) / 2 : prev != null ? prev + 1024 : next != null ? next - 1024 : 1024
    const snapshot = tasks
    setTasks((p) => p.map((t) => (t.id === id ? { ...t, status: col, position: pos } : t)))
    const r = await moveTask(id, col, next, prev)
    if (!r.ok) {
      setTasks(snapshot)
      toast(r.error, 'error')
    }
  }

  const done = tasks.filter((t) => t.status === 'done').length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-mute">{done}/{tasks.length} tasks done</p>
        {canEdit && <button className={btnPrimary} onClick={() => { setNewStatus('todo'); setEdit('new') }}><Plus size={16} /> Add task</button>}
      </div>

      {/* mobile column switcher */}
      <div className="flex gap-1.5 overflow-x-auto md:hidden">
        {COLS.map((c) => (
          <button key={c} onClick={() => setMobileCol(c)} className={cn('h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium', mobileCol === c ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>
            {label(c)} {byCol[c].length}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {COLS.map((c) => (
          <section
            key={c}
            onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(c) } }}
            onDragLeave={() => setOver((o) => (o === c ? null : o))}
            onDrop={(e) => { e.preventDefault(); drop(c) }}
            className={cn('flex min-h-40 flex-col gap-2.5 rounded-[20px] bg-[#eef0f2] p-3 transition', mobileCol !== c && 'hidden md:flex', over === c && 'ring-2 ring-sky-deep/40')}
          >
            <header className="flex items-center justify-between px-1.5 py-1">
              <span className="text-[13px] font-semibold">{label(c)} <span className="font-normal text-mute">{byCol[c].length}</span></span>
              {canEdit && <button aria-label={`Add to ${label(c)}`} onClick={() => { setNewStatus(c); setEdit('new') }} className="flex h-7 w-7 items-center justify-center rounded-lg text-mute hover:bg-white"><Plus size={15} /></button>}
            </header>
            {byCol[c].map((t) => (
              <article
                key={t.id}
                draggable={canEdit}
                onDragStart={() => setDragId(t.id)}
                onDragEnd={() => { setDragId(null); setOver(null) }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(c, t.id) }}
                onClick={() => setEdit(t)}
                className={cn('cursor-pointer rounded-2xl border border-line bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.02)] hover:border-[#d0d4d9]', dragId === t.id && 'opacity-40')}
              >
                <p className="text-sm font-medium leading-snug">{t.title}</p>
                <div className="mt-3 flex items-center gap-2">
                  <Badge tone={STATUS_TONE[t.priority] ?? 'grey'}>{label(t.priority)}</Badge>
                  {t.due_date && <span className="text-xs text-mute">{fmtDate(t.due_date)}</span>}
                  <span className="ml-auto">{t.assignee && <Avatar name={t.assignee.full_name} src={t.assignee.avatar_url} size={24} />}</span>
                </div>
                {/* mobile has no drag: quick move */}
                {canEdit && (
                  <select
                    aria-label="Move task"
                    value={t.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={async (e) => {
                      const s = e.target.value as Col
                      const snapshot = tasks
                      setTasks((p) => p.map((x) => (x.id === t.id ? { ...x, status: s, position: (byCol[s].at(-1)?.position ?? 0) + 1024 } : x)))
                      const r = await moveTask(t.id, s, null, byCol[s].at(-1)?.position ?? null)
                      if (!r.ok) { setTasks(snapshot); toast(r.error, 'error') }
                    }}
                    className="mt-3 h-8 w-full rounded-lg border border-line bg-canvas px-2 text-xs md:hidden"
                  >
                    {COLS.map((x) => <option key={x} value={x}>{label(x)}</option>)}
                  </select>
                )}
              </article>
            ))}
            {byCol[c].length === 0 && <p className="px-2 py-6 text-center text-xs text-mute">Drop tasks here</p>}
          </section>
        ))}
      </div>

      <TaskModal
        key={edit === 'new' ? 'new' : edit?.id ?? 'none'}
        task={edit}
        defaultStatus={newStatus}
        projectId={projectId}
        gameId={gameId}
        members={members}
        canEdit={canEdit}
        onClose={() => setEdit(null)}
        onSaved={(t, removedId) => {
          setEdit(null)
          setTasks((p) => (removedId ? p.filter((x) => x.id !== removedId) : p.some((x) => x.id === t.id) ? p.map((x) => (x.id === t.id ? { ...x, ...t } : x)) : [...p, t]))
        }}
      />
    </div>
  )
}

function TaskModal({ task, defaultStatus, projectId, gameId, members, canEdit, onClose, onSaved }: {
  task: any | 'new' | null; defaultStatus: Col; projectId?: string; gameId?: string; members: any[]; canEdit: boolean
  onClose: () => void; onSaved: (t: any, removedId?: string) => void
}) {
  const toast = useToast()
  const isNew = task === 'new'
  const t = isNew || !task ? null : task
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({
    title: t?.title ?? '', description: t?.description ?? '', priority: t?.priority ?? 'medium',
    assignee_id: t?.assignee_id ?? '', due_date: t?.due_date ?? '', status: t?.status ?? defaultStatus,
  })

  return (
    <Modal open={!!task} onClose={onClose} title={isNew ? 'New task' : 'Task'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!canEdit) return
          setErr(null)
          start(async () => {
            const body = { title: f.title, description: f.description || null, priority: f.priority as any, assignee_id: f.assignee_id || null, due_date: f.due_date || null }
            const assignee = members.find((m) => m.id === f.assignee_id)
            const assigneeObj = assignee ? { id: assignee.id, full_name: assignee.full_name, avatar_url: assignee.avatar_url } : null
            if (isNew) {
              const r = await createTask({ ...body, projectId, gameId, status: f.status as any })
              if (!r.ok) return setErr(r.error)
              onSaved({ ...(r.data as any), assignee: assigneeObj })
            } else {
              const r = await updateTask(t.id, body)
              if (!r.ok) return setErr(r.error)
              onSaved({ id: t.id, ...body, assignee: assigneeObj })
            }
            toast('Saved')
          })
        }}
      >
        <Field label="Title"><input className={input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} disabled={!canEdit} autoFocus /></Field>
        <Field label="Description"><textarea className={cn(input, 'h-24 py-3')} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} disabled={!canEdit} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Priority"><select className={input} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} disabled={!canEdit}>{PRIORITY.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select></Field>
          <Field label="Due date"><input type="date" className={input} value={f.due_date ?? ''} onChange={(e) => setF({ ...f, due_date: e.target.value })} disabled={!canEdit} /></Field>
          <Field label="Assignee">
            <select className={input} value={f.assignee_id ?? ''} onChange={(e) => setF({ ...f, assignee_id: e.target.value })} disabled={!canEdit}>
              <option value="">Unassigned</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name ?? m.email}</option>)}
            </select>
          </Field>
        </div>
        {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
        {canEdit && (
          <div className="flex items-center justify-between gap-2">
            {!isNew ? (
              <button type="button" className="flex items-center gap-1.5 text-sm text-[#8a1c1c]" onClick={async () => {
                const r = await deleteTask(t.id)
                if (r.ok) { toast('Task deleted'); onSaved(t, t.id) } else setErr(r.error)
              }}><Trash2 size={15} /> Delete</button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
              <button className={btnPrimary} disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  )
}
