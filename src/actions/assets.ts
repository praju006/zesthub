'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'
import { cleanSearch } from '@/lib/utils'

const status = z.enum(['wip', 'review', 'approved'])

export async function list3dAssets(f: { status?: z.infer<typeof status>; tag?: string; q?: string; projectId?: string } = {}) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('assets_3d').select('*, owner:owner_id(id, full_name, avatar_url)').order('updated_at', { ascending: false })
    if (f.status) q = q.eq('status', status.parse(f.status))
    if (f.tag) q = q.contains('tags', [f.tag])
    if (f.projectId) q = q.eq('project_id', f.projectId)
    if (f.q && cleanSearch(f.q)) q = q.ilike('name', `%${cleanSearch(f.q)}%`)
    return unwrap(await q) as any[]
  })
}

export async function get3dAsset(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const [asset, versions, renders] = await Promise.all([
      supabase.from('assets_3d').select('*, owner:owner_id(id, full_name, avatar_url)').eq('id', id).single(),
      supabase.from('asset_versions').select('*, uploader:uploaded_by(id, full_name)').eq('asset_id', id).order('version', { ascending: false }),
      supabase.from('asset_renders').select('*').eq('asset_id', id).order('created_at', { ascending: false }),
    ])
    return { asset: unwrap(asset) as any, versions: unwrap(versions) as any[], renders: unwrap(renders) as any[] }
  })
}

const assetInput = z.object({
  name: z.string().trim().min(2, 'Name your asset').max(100),
  description: z.string().max(2000).nullish(),
  format: z.string().max(20).nullish(),
  poly_count: z.number().int().nonnegative().nullish(),
  tags: z.array(z.string().trim().min(1).max(24)).max(10).default([]),
  project_id: z.string().uuid().nullish(),
  thumbnail_path: z.string().nullish(),
})
const fileInput = z.object({ file_path: z.string().min(1), file_size: z.number().nullish(), notes: z.string().max(1000).nullish() })

/** After uploading the file to `assets-3d` (see storage.createUploadTarget). */
export async function create3dAsset(asset: z.input<typeof assetInput>, file: z.input<typeof fileInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const f = fileInput.parse(file)
    const created = unwrap(await supabase.from('assets_3d').insert(assetInput.parse(asset)).select('id').single())
    unwrapOk(await supabase.from('asset_versions').insert({ asset_id: created.id, version: 1, ...f }))
    return created.id as string
  })
}

export async function addAssetVersion(assetId: string, file: z.input<typeof fileInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const f = fileInput.parse(file)
    const latest = await supabase.from('asset_versions').select('version').eq('asset_id', assetId).order('version', { ascending: false }).limit(1).maybeSingle()
    const version = (latest.data?.version ?? 0) + 1
    unwrapOk(await supabase.from('asset_versions').insert({ asset_id: assetId, version, ...f }))
    unwrapOk(await supabase.from('assets_3d').update({ current_version: version, status: 'wip' }).eq('id', assetId))
    return version
  })
}

export async function updateAsset(id: string, input: Partial<z.input<typeof assetInput>> & { status?: z.infer<typeof status> }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = assetInput.partial().extend({ status: status.optional() }).parse(input)
    unwrapOk(await supabase.from('assets_3d').update(v).eq('id', id))
  })
}

export async function addAssetRender(assetId: string, filePath: string, caption?: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('asset_renders').insert({ asset_id: assetId, file_path: filePath, caption: caption ?? null }))
  })
}

export async function deleteAsset(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('assets_3d').delete().eq('id', id))
  })
}

/** Shared resource library (tips, add-ons, HDRIs, game dev links). */
export async function listResources(section: '3d' | 'game' | 'general') {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('resources').select('*').eq('section', section).order('created_at', { ascending: false })) as any[]
  })
}

export async function addResource(input: { section: '3d' | 'game' | 'general'; kind?: string; title: string; url?: string | null; body?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({
      section: z.enum(['3d', 'game', 'general']),
      kind: z.string().max(20).default('link'),
      title: z.string().trim().min(2).max(120),
      url: z.string().url().nullish(),
      body: z.string().max(3000).nullish(),
    }).parse(input)
    unwrapOk(await supabase.from('resources').insert(v))
  })
}
