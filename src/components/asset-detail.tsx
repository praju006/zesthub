'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Download, Upload } from 'lucide-react'
import { Badge } from './ui'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnGhost, btnPrimary, card } from './styles'
import { ASSET_TONE } from './assets-app'
import { fmtDate } from '@/lib/cn'
import { addAssetVersion, deleteAsset, updateAsset } from '@/actions/assets'
import { getSignedUrl } from '@/actions/storage'
import { uploadFile } from '@/lib/upload'

export function AssetDetail({ asset: a, versions }: { asset: any; versions: any[]; renders: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const canEdit = me.role !== 'guest'
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <Link href="/3d" className="mb-3 inline-flex items-center gap-1 text-[13px] text-mute hover:text-ink"><ChevronLeft size={14} /> 3D Studio</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5"><h1 className="text-[28px] font-semibold tracking-tight">{a.name}</h1><Badge tone={ASSET_TONE[a.status] ?? 'grey'}>{a.status}</Badge></div>
            <p className="mt-1 text-sm text-mute">{a.owner?.full_name} · v{a.current_version} · {a.format ?? 'file'}{a.poly_count ? ` · ${a.poly_count.toLocaleString()} polys` : ''}</p>
            {a.description && <p className="mt-2 max-w-xl text-sm">{a.description}</p>}
          </div>
          {canEdit && (
            <div className="flex gap-2">
              <select value={a.status} className="h-10 rounded-xl border border-line bg-white px-3 text-sm" onChange={async (e) => { const r = await updateAsset(a.id, { status: e.target.value as any }); if (r.ok) router.refresh(); else toast(r.error, 'error') }}>
                <option value="wip">WIP</option><option value="review">Review</option><option value="approved">Approved</option>
              </select>
              <input ref={file} type="file" hidden onChange={async (e) => {
                const fl = e.target.files?.[0]; if (!fl) return
                setBusy(true)
                try { const path = await uploadFile('assets-3d', fl); const r = await addAssetVersion(a.id, { file_path: path, file_size: fl.size }); if (!r.ok) throw new Error(r.error); toast(`Version ${r.data} added`); router.refresh() } catch (x) { toast((x as Error).message, 'error') } finally { setBusy(false); e.target.value = '' }
              }} />
              <button className={btnPrimary} disabled={busy} onClick={() => file.current?.click()}><Upload size={15} /> {busy ? 'Uploading…' : 'New version'}</button>
            </div>
          )}
        </div>
      </div>
      <section className={`${card} p-5`}>
        <h2 className="mb-3 font-semibold">Versions</h2>
        <ul className="divide-y divide-line">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-3 text-sm">
              <Badge tone="blue">v{v.version}</Badge>
              <span className="min-w-0 flex-1 truncate text-mute">{v.uploader?.full_name} · {fmtDate(v.created_at)}{v.notes ? ` · ${v.notes}` : ''}</span>
              <button className={`${btnGhost} h-9 px-3`} onClick={async () => { const r = await getSignedUrl('assets-3d', v.file_path); if (r.ok) window.open(r.data, '_blank', 'noopener'); else toast(r.error, 'error') }}><Download size={14} /> Download</button>
            </li>
          ))}
        </ul>
      </section>
      {canEdit && <button className="self-start text-sm text-[#8a1c1c]" onClick={async () => { if (!confirm('Delete this asset and all versions?')) return; const r = await deleteAsset(a.id); if (r.ok) router.push('/3d'); else toast(r.error, 'error') }}>Delete asset</button>}
    </div>
  )
}
