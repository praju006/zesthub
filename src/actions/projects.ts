'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'
import { cleanSearch } from '@/lib/utils'

const status = z.enum(['planning', 'in_progress', 'in_review', 'delivered', 'on_hold'])
const category = z.enum(['web', '3d', 'game', 'ai', 'design', 'other'])

export async function listProjects(f: { status?: z.infer<typeof status>; category?: z.infer<typeof category>; q?: string } = {}) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase
      .from('projects_with_progress')
      .select('*, project_members(user_id, role, profiles(id, full_name, avatar_url))')
      .order('created_at', { ascending: false })
    if (f.status) q = q.eq('status', status.parse(f.status))
    if (f.category) q = q.eq('category', category.parse(f.category))
    if (f.q && cleanSearch(f.q)) q = q.ilike('name', `%${cleanSearch(f.q)}%`)
    return unwrap(await q) as any[]
  })
}

export async function getProject(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const [project, tasks, channel] = await Promise.all([
      supabase.from('projects_with_progress')
        .select('*, project_members(user_id, role, profiles(id, full_name, avatar_url, team_role))').eq('id', id).single(),
      supabase.from('tasks').select('*, assignee:assignee_id(id, full_name, avatar_url)')
        .eq('project_id', id).order('position'),
      supabase.from('channels').select('id').eq('project_id', id).maybeSingle(),
    ])
    return { project: unwrap(project) as any, tasks: unwrap(tasks) as any[], channelId: (channel.data?.id ?? null) as string | null }
  })
}

const projectInput = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(100),
  description: z.string().max(5000).nullish(),
  client: z.string().max(100).nullish(),
  category: category.default('web'),
  status: status.default('planning'),
  start_date: z.string().nullish(),
  deadline: z.string().nullish(),
  tech_stack: z.array(z.string().trim().min(1).max(30)).max(30).default([]),
   links: z.record(z.string(), z.string().url().or(z.literal(''))).default({}),
})

export async function createProject(input: z.input<typeof projectInput> & { memberIds?: string[] }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const { memberIds = [], ...rest } = input
    const id = unwrap(await supabase.from('projects').insert(projectInput.parse(rest)).select('id').single()).id as string
    const ids = z.array(z.string().uuid()).parse(memberIds)
    if (ids.length) {
      unwrapOk(await supabase.from('project_members').upsert(ids.map((user_id) => ({ project_id: id, user_id })), { ignoreDuplicates: true }))
    }
    return id
  })
}

export async function updateProject(id: string, input: Partial<z.input<typeof projectInput>>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('projects').update(projectInput.partial().parse(input)).eq('id', id))
  })
}

export async function addProjectMember(projectId: string, userId: string, role = 'member') {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('project_members').upsert({ project_id: projectId, user_id: userId, role }))
  })
}

export async function removeProjectMember(projectId: string, userId: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('project_members').delete().eq('project_id', projectId).eq('user_id', userId))
  })
}

export async function deleteProject(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('projects').delete().eq('id', id))
  })
}
