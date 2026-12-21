'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const entity = z.enum(['idea', 'project', 'hackathon', 'asset', 'game'])
type Entity = z.infer<typeof entity>

export async function listComments(entityType: Entity, entityId: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(
      await supabase
        .from('comments')
        .select('id, parent_id, body, meta, created_at, edited_at, author:author_id(id, full_name, avatar_url)')
        .eq('entity_type', entity.parse(entityType))
        .eq('entity_id', z.string().uuid().parse(entityId))
        .order('created_at'),
    ) as any[]
  })
}

export async function addComment(input: {
  entityType: Entity
  entityId: string
  body: string
  parentId?: string | null
  meta?: Record<string, unknown>
}) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z
      .object({
        entityType: entity,
        entityId: z.string().uuid(),
        body: z.string().trim().min(1, 'Write something first').max(4000),
        parentId: z.string().uuid().nullish(),
                meta: z.record(z.string(), z.unknown()).default({}),
      })
      .parse(input)
    return unwrap(
      await supabase
        .from('comments')
        .insert({ entity_type: v.entityType, entity_id: v.entityId, body: v.body, parent_id: v.parentId ?? null, meta: v.meta })
        .select('id, parent_id, body, meta, created_at, author:author_id(id, full_name, avatar_url)')
        .single(),
    ) as any
  })
}

export async function deleteComment(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('comments').delete().eq('id', id))
  })
}
