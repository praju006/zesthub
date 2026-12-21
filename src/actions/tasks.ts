'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const status = z.enum(['todo', 'in_progress', 'review', 'done'])
const priority = z.enum(['low', 'medium', 'high', 'urgent'])
const SELECT = '*, assignee:assignee_id(id, full_name, avatar_url)'

export async function listTasks(scope: { projectId?: string; gameId?: string }) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('tasks').select(SELECT).order('position')
    if (scope.projectId) q = q.eq('project_id', scope.projectId)
    else if (scope.gameId) q = q.eq('game_id', scope.gameId)
    else throw new Error('projectId or gameId required')
    return unwrap(await q) as any[]
  })
}

/** Tasks assigned to me (dashboard "My tasks"). */
export async function listMyTasks(limit = 20) {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    return unwrap(
      await supabase
        .from('tasks')
        .select('*, project:project_id(id, name), game:game_id(id, name)')
        .eq('assignee_id', user.id)
        .neq('status', 'done')
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(limit),
    ) as any[]
  })
}

const taskInput = z.object({
  projectId: z.string().uuid().nullish(),
  gameId: z.string().uuid().nullish(),
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().max(5000).nullish(),
  status: status.default('todo'),
  priority: priority.default('medium'),
  assignee_id: z.string().uuid().nullish(),
  due_date: z.string().nullish(),
  labels: z.array(z.string().trim().min(1).max(24)).max(10).default([]),
})

export async function createTask(input: z.input<typeof taskInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const { projectId, gameId, ...rest } = taskInput.parse(input)
    if (!projectId === !gameId) throw new Error('A task belongs to exactly one project or game')

    // put new tasks at the bottom of their column
    let last = supabase.from('tasks').select('position').eq('status', rest.status).order('position', { ascending: false }).limit(1)
    last = projectId ? last.eq('project_id', projectId) : last.eq('game_id', gameId!)
    const position = ((await last.maybeSingle()).data?.position ?? 0) + 1024

    return unwrap(
      await supabase.from('tasks').insert({ ...rest, project_id: projectId ?? null, game_id: gameId ?? null, position }).select(SELECT).single(),
    ) as any
  })
}

export async function updateTask(id: string, input: Partial<Omit<z.input<typeof taskInput>, 'projectId' | 'gameId'>>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = taskInput.omit({ projectId: true, gameId: true }).partial().parse(input)
    unwrapOk(await supabase.from('tasks').update(v).eq('id', id))
  })
}

/** Drag-and-drop: pass the neighbours' positions; the new one lands between them. */
export async function moveTask(id: string, newStatus: z.infer<typeof status>, before?: number | null, after?: number | null) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const s = status.parse(newStatus)
    let position: number
    if (before != null && after != null) position = (before + after) / 2
    else if (before != null) position = before - 1024
    else if (after != null) position = after + 1024
    else position = 1024
    unwrapOk(await supabase.from('tasks').update({ status: s, position }).eq('id', id))
    return position
  })
}

export async function deleteTask(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('tasks').delete().eq('id', id))
  })
}
