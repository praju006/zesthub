'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap } from '@/lib/action'
import { safeFileName } from '@/lib/utils'

const bucket = z.enum(['avatars', 'chat-attachments', 'assets-3d', 'game-builds', 'project-files', 'whiteboard'])
type Bucket = z.infer<typeof bucket>

/**
 * Step 1 of an upload: get a signed URL, then in the browser call
 *   supabase.storage.from(bucket).uploadToSignedUrl(path, token, file)
 * Paths are `<userId>/<uuid>-<name>` (chat attachments: `<channelId>/<uuid>-<name>`).
 */
export async function createUploadTarget(b: Bucket, fileName: string, channelId?: string) {
  return guarded(async () => {
    const { supabase, user } = await writerCtx()
    const name = `${crypto.randomUUID()}-${safeFileName(fileName)}`
    const folder = bucket.parse(b) === 'chat-attachments' ? z.string().uuid().parse(channelId) : user.id
    const path = `${folder}/${name}`
    const res = unwrap(await supabase.storage.from(b).createSignedUploadUrl(path))
    return { bucket: b, path, token: res.token, signedUrl: res.signedUrl }
  })
}

/** Time-limited download/preview URL for a private file. */
export async function getSignedUrl(b: Bucket, path: string, expiresIn = 3600) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.storage.from(bucket.parse(b)).createSignedUrl(path, Math.min(expiresIn, 86400))).signedUrl
  })
}

export async function getSignedUrls(b: Bucket, paths: string[]) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const rows = unwrap(await supabase.storage.from(bucket.parse(b)).createSignedUrls(paths.slice(0, 100), 3600))
    return Object.fromEntries(rows.map((r) => [r.path ?? '', r.signedUrl]))
  })
}

export async function getAvatarPublicUrl(path: string) {
  const { supabase } = await memberCtx()
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}
