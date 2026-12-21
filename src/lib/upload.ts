'use client'

import { createUploadTarget } from '@/actions/storage'
import { createClient } from '@/lib/supabase/client'

type Bucket = Parameters<typeof createUploadTarget>[0]

/** Signed-URL upload from the browser. Returns the stored path. */
export async function uploadFile(bucket: Bucket, file: File, channelId?: string) {
  const t = await createUploadTarget(bucket, file.name, channelId)
  if (!t.ok) throw new Error(t.error)
  const up = await createClient().storage.from(t.data.bucket).uploadToSignedUrl(t.data.path, t.data.token, file)
  if (up.error) throw new Error(up.error.message)
  return t.data.path
}
