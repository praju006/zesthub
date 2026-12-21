'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Download, Upload } from 'lucide-react'
import { Avatar, Badge, EmptyState } from './ui'
import { Markdown } from './markdown'
import { ProjectBoard } from './project-board'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card, input, STATUS_TONE } from './styles'
import { STAGES, STAGE_TONE } from './games-app'
import { cn, fmtDate, timeAgo } from '@/lib/cn'
import { addGameBuild, addPlaytestFeedback, createBug, saveDesignDoc, updateBug, updateGame } from '@/actions/games'
import { getSignedUrl } from '@/actions/storage'
import { uploadFile } from '@/lib/upload'

const TABS = ['Overview', 'Design doc', 'Tasks', 'Bugs', 'Builds', 'Playtests'] as const
const SEV: Record<string, any> = { low: 'grey', medium: 'blue', high: 'amber', critical: 'red' }

export function GameDetail({ game: g, builds, feedback, bugs: initBugs, tasks, members }: { game: any; builds: any[]; feedback: any[]; bugs: any[]; tasks: any[]; members: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const canEdit = me.role !== 'guest'
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview')
  const [doc, setDoc] = useState<string>(g.design_doc ?? '')
  const [editDoc, setEditDoc] = useState(false)
  const [bugs, setBugs] = useState(initBugs)
  const [bugTitle, setBugTitle] = useState('')
  const [sev, setSev] = useState('medium')
  const [fb, setFb] = useState({ kind: 'praise', rating: '5', body: '' })
  const [ver, setVer] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  void STATUS_TONE

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <Link href="/game" className="mb-3 inline-flex items-center gap-1 text-[13px] text-mute hover:text-ink"><ChevronLeft size={14} /> Game Dev</Link>
        <div className="flex flex-wrap items-center gap-2.5"><h1 className="text-[28px] font-semibold tracking-tight">{g.name}</h1><Badge tone={STAGE_TONE[g.stage]}>{g.stage}</Badge></div>
        <p className="mt-1 text-sm text-mute">{[g.engine, g.genre].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="flex gap-1.5 overflow-x-auto">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={cn('h-9 shrink-0 rounded-full border px-4 text-[13px] font-medium', tab === t ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>{t}</button>)}</div>

      {tab === 'Overview' && (
        <div className={`${card} flex flex-col gap-4 p-5`}>
          {g.pitch && <div><p className="text-xs font-semibold uppercase text-mute">Pitch</p><p className="text-sm">{g.pitch}</p></div>}
          {g.core_loop && <div><p className="text-xs font-semibold uppercase text-mute">Core loop</p><p className="text-sm">{g.core_loop}</p></div>}
          {canEdit && (
            <div className="flex items-center gap-2 text-sm">Stage
              <select className="h-10 rounded-xl border border-line px-3" value={g.stage} onChange={async (e) => { const r = await updateGame(g.id, { stage: e.target.value as any }); if (r.ok) router.refresh(); else toast(r.error, 'error') }}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
            </div>
          )}
        </div>
      )}

      {tab === 'Design doc' && (
        <div className={`${card} p-5`}>
          {editDoc ? (
            <div className="flex flex-col gap-3">
              <textarea className={`${input} h-96 py-3 font-mono`} value={doc} onChange={(e) => setDoc(e.target.value)} />
              <div className="flex justify-end gap-2"><button className={btnGhost} onClick={() => setEditDoc(false)}>Cancel</button><button className={btnPrimary} onClick={async () => { const r = await saveDesignDoc(g.id, doc); if (r.ok) { toast('Saved'); setEditDoc(false) } else toast(r.error, 'error') }}>Save</button></div>
            </div>
          ) : (
            <>
              {doc ? <Markdown text={doc} /> : <EmptyState title="No design doc yet" hint="Write the GDD in Markdown." />}
              {canEdit && <button className={`${btnGhost} mt-4`} onClick={() => setEditDoc(true)}>Edit</button>}
            </>
          )}
        </div>
      )}

      {tab === 'Tasks' && <ProjectBoard gameId={g.id} initial={tasks} members={members} />}

      {tab === 'Bugs' && (
        <div className="flex flex-col gap-4">
          {canEdit && (
            <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await createBug(g.id, { title: bugTitle, severity: sev as any }); if (!r.ok) return toast(r.error, 'error'); setBugs((b) => [r.data, ...b]); setBugTitle('') }}>
              <input className={`${input} h-10 flex-1`} placeholder="Describe the bug" value={bugTitle} onChange={(e) => setBugTitle(e.target.value)} />
              <select className="h-10 rounded-xl border border-line px-3 text-sm" value={sev} onChange={(e) => setSev(e.target.value)}>{Object.keys(SEV).map((s) => <option key={s}>{s}</option>)}</select>
              <button className={`${btnPrimary} h-10`}>Report</button>
            </form>
          )}
          {bugs.length === 0 ? <EmptyState title="No bugs" hint="Nothing reported. Suspicious." /> : (
            <ul className={`${card} divide-y divide-line`}>
              {bugs.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  <Badge tone={SEV[b.severity]}>{b.severity}</Badge><span className="min-w-0 flex-1 font-medium">{b.title}</span>
                  {canEdit ? (
                    <select value={b.status} className="h-9 rounded-lg border border-line px-2 text-xs" onChange={async (e) => { const s = e.target.value; setBugs((p) => p.map((x) => (x.id === b.id ? { ...x, status: s } : x))); const r = await updateBug(b.id, { status: s as any }); if (!r.ok) { toast(r.error, 'error'); router.refresh() } }}>
                      {['open', 'in_progress', 'fixed', 'wont_fix'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                    </select>
                  ) : <Badge>{b.status}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'Builds' && (
        <div className="flex flex-col gap-4">
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <input className={`${input} h-10 w-40`} placeholder="Version e.g. 0.3.1" value={ver} onChange={(e) => setVer(e.target.value)} />
              <input ref={file} type="file" hidden onChange={async (e) => {
                const fl = e.target.files?.[0]; if (!fl) return
                if (!ver.trim()) { toast('Enter a version first', 'error'); e.target.value = ''; return }
                setBusy(true)
                try { const path = await uploadFile('game-builds', fl); const r = await addGameBuild(g.id, { version: ver, file_path: path, file_size: fl.size }); if (!r.ok) throw new Error(r.error); toast('Build uploaded'); setVer(''); router.refresh() } catch (x) { toast((x as Error).message, 'error') } finally { setBusy(false); e.target.value = '' }
              }} />
              <button className={`${btnPrimary} h-10`} disabled={busy} onClick={() => file.current?.click()}><Upload size={15} /> {busy ? 'Uploading…' : 'Upload build'}</button>
            </div>
          )}
          {builds.length === 0 ? <EmptyState title="No builds yet" /> : (
            <ul className={`${card} divide-y divide-line`}>
              {builds.map((b) => (
                <li key={b.id} className="flex items-center gap-3 p-4 text-sm"><Badge tone="blue">{b.version}</Badge><span className="flex-1 text-mute">{b.uploader?.full_name} · {fmtDate(b.created_at)}</span>
                  <button className={`${btnGhost} h-9 px-3`} onClick={async () => { const r = await getSignedUrl('game-builds', b.file_path); if (r.ok) window.open(r.data, '_blank', 'noopener'); else toast(r.error, 'error') }}><Download size={14} /></button></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'Playtests' && (
        <div className="flex flex-col gap-4">
          {canEdit && (
            <form className={`${card} flex flex-col gap-3 p-4`} onSubmit={async (e) => { e.preventDefault(); const r = await addPlaytestFeedback(g.id, { kind: fb.kind as any, rating: Number(fb.rating), body: fb.body }); if (!r.ok) return toast(r.error, 'error'); toast('Thanks for the feedback'); setFb({ ...fb, body: '' }); router.refresh() }}>
              <div className="flex gap-2">
                <select className="h-10 rounded-xl border border-line px-3 text-sm" value={fb.kind} onChange={(e) => setFb({ ...fb, kind: e.target.value })}>{['praise', 'bug', 'feature', 'balance', 'other'].map((k) => <option key={k}>{k}</option>)}</select>
                <select className="h-10 rounded-xl border border-line px-3 text-sm" value={fb.rating} onChange={(e) => setFb({ ...fb, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
              </div>
              <textarea className={`${input} h-20 py-3`} placeholder="What did you notice?" value={fb.body} onChange={(e) => setFb({ ...fb, body: e.target.value })} />
              <button className={`${btnPrimary} self-end`}>Send feedback</button>
            </form>
          )}
          {feedback.length === 0 ? <EmptyState title="No playtest feedback yet" /> : feedback.map((f) => (
            <div key={f.id} className={`${card} flex gap-3 p-4`}><Avatar name={f.author?.full_name} src={f.author?.avatar_url} size={32} />
              <div className="min-w-0"><p className="text-sm"><span className="font-semibold">{f.author?.full_name}</span> <Badge className="ml-1">{f.kind}</Badge>{f.rating ? <span className="ml-2 text-xs">{'★'.repeat(f.rating)}</span> : null} <span className="text-xs text-mute">{timeAgo(f.created_at)}</span></p><p className="text-sm text-[#3c4043]">{f.body}</p></div></div>
          ))}
        </div>
      )}
    </div>
  )
}
