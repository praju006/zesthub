'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Box, Plus, Upload } from 'lucide-react'
import { Avatar, Badge, EmptyState, PageHeader } from './ui'
import { Field, Modal } from './modal'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card, input, STATUS_TONE } from './styles'
import { cn } from '@/lib/cn'
import { create3dAsset } from '@/actions/assets'
import { uploadFile } from '@/lib/upload'

const TONE: Record<string, any> = { wip: 'blue', review: 'amber', approved: 'green' }
export { TONE as ASSET_TONE }

export function AssetsApp({ initial }: { initial: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', description: '', tags: '', poly: '' })
  const file = useRef<HTMLInputElement>(null)
  const list = initial.filter((a) => filter === 'all' || a.status === filter)
  void STATUS_TONE

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader title="3D Studio" subtitle="Models, versions and renders in one place."
        actions={me.role !== 'guest' ? <button className={btnPrimary} onClick={() => setOpen(true)}><Plus size={16} /> Upload asset</button> : undefined} />
      <div className="flex gap-1.5">
        {['all', 'wip', 'review', 'approved'].map((s) => <button key={s} onClick={() => setFilter(s)} className={cn('h-9 rounded-full border px-4 text-[13px] font-medium uppercase', filter === s ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>{s}</button>)}
      </div>
      {list.length === 0 ? <EmptyState title="No assets yet" hint="Upload a .glb, .fbx, .blend or any model file." /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => (
            <Link key={a.id} href={`/3d/${a.id}`} className={`${card} flex flex-col gap-3 p-4 transition hover:border-sky-deep/30`}>
              <div className="flex h-32 items-center justify-center rounded-2xl bg-sky-soft text-sky-deep"><Box size={36} /></div>
              <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{a.name}</h3><Badge tone={TONE[a.status] ?? 'grey'}>{a.status}</Badge></div>
              <div className="flex items-center gap-2 text-xs text-mute"><Avatar name={a.owner?.full_name} src={a.owner?.avatar_url} size={20} />{a.owner?.full_name}<span className="ml-auto">v{a.current_version ?? 1}{a.format ? ` · ${a.format}` : ''}</span></div>
            </Link>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Upload asset">
        <form className="flex flex-col gap-4" onSubmit={async (e) => {
          e.preventDefault(); setErr(null)
          const fl = file.current?.files?.[0]
          if (!fl) return setErr('Choose a model file')
          setBusy(true)
          try {
            const path = await uploadFile('assets-3d', fl)
            const r = await create3dAsset(
              { name: f.name || fl.name.replace(/\.[^.]+$/, ''), description: f.description || null, format: fl.name.split('.').pop()?.toLowerCase() ?? null, poly_count: f.poly ? Number(f.poly) : null, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean) },
              { file_path: path, file_size: fl.size },
            )
            if (!r.ok) throw new Error(r.error)
            toast('Asset uploaded'); setOpen(false); router.push(`/3d/${r.data}`)
          } catch (e2) { setErr((e2 as Error).message) } finally { setBusy(false) }
        }}>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-[#d9dce0] bg-canvas p-6 text-sm text-mute"><Upload size={20} /><span>{file.current?.files?.[0]?.name ?? 'Choose a file'}</span><input ref={file} type="file" className="hidden" onChange={() => setF({ ...f })} /></label>
          <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Defaults to the file name" /></Field>
          <Field label="Description"><textarea className={cn(input, 'h-20 py-3')} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tags"><input className={input} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="room, prop" /></Field>
            <Field label="Poly count"><input type="number" className={input} value={f.poly} onChange={(e) => setF({ ...f, poly: e.target.value })} /></Field>
          </div>
          {err && <p className="text-sm text-[#8a1c1c]">{err}</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button><button className={btnPrimary} disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button></div>
        </form>
      </Modal>
    </div>
  )
}
