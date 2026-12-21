import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanSearch } from '@/lib/utils'
import { toOrQuery } from './query'

export type ToolDef = { name: string; description: string; input_schema: Record<string, unknown> }
export type Source = { type: string; id: string; title: string; href: string }
export type ToolCtx = { supabase: SupabaseClient; userId: string }
type ToolOutput = { result: unknown; sources: Source[]; error?: boolean }

export const TOOLS: ToolDef[] = [
  {
    name: 'search_workspace',
    description: 'Full-text search across everything in the workspace (ideas, projects, tasks, hackathons, 3D assets, games, bugs, chat messages, comments). Use first for open-ended questions.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords or a short natural-language question' },
        types: { type: 'array', items: { type: 'string', enum: ['ideas', 'projects', 'tasks', 'hackathons', 'assets_3d', 'games', 'bugs', 'messages', 'comments'] }, description: 'Optional filter' },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_projects',
    description: 'List projects with status, deadline, progress and team. Optionally filter by status or category.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['planning', 'in_progress', 'in_review', 'delivered', 'on_hold'] },
        category: { type: 'string', enum: ['web', '3d', 'game', 'ai', 'design', 'other'] },
      },
    },
  },
  {
    name: 'get_project',
    description: 'Full detail for one project (found by name): description, tech stack, links, members and every task.',
    input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'list_ideas',
    description: 'List ideas with vote counts.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['raw', 'exploring', 'validated', 'building', 'shelved'] },
        sort: { type: 'string', enum: ['votes', 'newest'] },
        limit: { type: 'integer', minimum: 1, maximum: 25 },
      },
    },
  },
  {
    name: 'list_tasks',
    description: "List tasks. 'assignee' may be 'me' or part of a teammate's name. Use due_within_days for deadlines (overdue tasks are included).",
    input_schema: {
      type: 'object',
      properties: {
        assignee: { type: 'string' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'review', 'done'] },
        project: { type: 'string', description: 'Project name (partial ok)' },
        due_within_days: { type: 'integer', minimum: 0, maximum: 365 },
        include_done: { type: 'boolean' },
      },
    },
  },
  {
    name: 'list_hackathons',
    description: 'List hackathons by phase.',
    input_schema: { type: 'object', properties: { phase: { type: 'string', enum: ['upcoming', 'ongoing', 'past'] } } },
  },
  {
    name: 'recent_messages',
    description: 'Most recent chat messages from a channel (by name, e.g. "dev"). Only channels the user can access.',
    input_schema: {
      type: 'object',
      properties: { channel: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 60 }, since_hours: { type: 'integer', minimum: 1, maximum: 720 } },
      required: ['channel'],
    },
  },
  {
    name: 'team_workload',
    description: 'Open task counts per teammate (and overdue counts). Use to answer "who is free / busy".',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'create_idea',
    description: 'Create a new idea in the Ideas board. Only when the user asks to save/create one.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' }, pitch: { type: 'string' }, problem: { type: 'string' }, solution: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        pros: { type: 'array', items: { type: 'string' } }, cons: { type: 'array', items: { type: 'string' } },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_task',
    description: 'Create a task in a project (found by name). Only when the user asks.',
    input_schema: {
      type: 'object',
      properties: {
        project: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' },
        assignee: { type: 'string', description: "'me' or part of a teammate's name" },
        due_date: { type: 'string', description: 'YYYY-MM-DD' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      },
      required: ['project', 'title'],
    },
  },
]

const src = (type: string, id: string, title: string, href: string): Source => ({ type, id, title, href })

async function findProject(ctx: ToolCtx, name: string) {
  const { data } = await ctx.supabase.from('projects').select('id, name').ilike('name', `%${cleanSearch(name)}%`).limit(1).maybeSingle()
  return data as { id: string; name: string } | null
}

async function findPerson(ctx: ToolCtx, who: string) {
  if (who.toLowerCase() === 'me') return { id: ctx.userId, full_name: 'you' }
  const { data } = await ctx.supabase.from('profiles').select('id, full_name').eq('approved', true).ilike('full_name', `%${cleanSearch(who)}%`).limit(1).maybeSingle()
  return data as { id: string; full_name: string } | null
}

const today = () => new Date().toISOString().slice(0, 10)

export async function runTool(name: string, input: any, ctx: ToolCtx): Promise<ToolOutput> {
  try {
    return await dispatch(name, input ?? {}, ctx)
  } catch (e) {
    return { result: { error: e instanceof Error ? e.message : 'Tool failed' }, sources: [], error: true }
  }
}

async function dispatch(name: string, input: any, ctx: ToolCtx): Promise<ToolOutput> {
  const { supabase } = ctx
  switch (name) {
    case 'search_workspace': {
      const q = toOrQuery(String(input.query ?? ''))
      if (!q) return { result: [], sources: [] }
      const { data, error } = await supabase.rpc('search_workspace', { q, entity_types: input.types ?? null, max_results: 10 })
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as any[]
      return {
        result: rows.map((r) => ({ type: r.entity_type, title: r.title, snippet: r.snippet })),
        sources: rows.map((r) => src(r.entity_type, r.entity_id, r.title, r.href)),
      }
    }
    case 'list_projects': {
      let q = supabase.from('projects_with_progress').select('id, name, client, category, status, deadline, progress, total_tasks, done_tasks, project_members(profiles(full_name))').order('deadline', { ascending: true, nullsFirst: false }).limit(30)
      if (input.status) q = q.eq('status', input.status)
      if (input.category) q = q.eq('category', input.category)
      const { data, error } = await q
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as any[]
      return {
        result: rows.map((p) => ({ name: p.name, client: p.client ?? 'internal', category: p.category, status: p.status, deadline: p.deadline, progress: `${p.progress}% (${p.done_tasks}/${p.total_tasks} tasks)`, team: (p.project_members ?? []).map((m: any) => m.profiles?.full_name).filter(Boolean) })),
        sources: rows.map((p) => src('project', p.id, p.name, `/projects/${p.id}`)),
      }
    }
    case 'get_project': {
      const p = await findProject(ctx, String(input.name ?? ''))
      if (!p) return { result: { error: 'No project matches that name' }, sources: [] }
      const [proj, tasks] = await Promise.all([
        supabase.from('projects_with_progress').select('*, project_members(role, profiles(full_name, team_role))').eq('id', p.id).single(),
        supabase.from('tasks').select('title, status, priority, due_date, assignee:assignee_id(full_name)').eq('project_id', p.id).order('position'),
      ])
      if (proj.error) throw new Error(proj.error.message)
      const d = proj.data as any
      return {
        result: {
          name: d.name, description: d.description, client: d.client ?? 'internal', category: d.category, status: d.status,
          start_date: d.start_date, deadline: d.deadline, progress: d.progress, tech_stack: d.tech_stack, links: d.links,
          team: (d.project_members ?? []).map((m: any) => `${m.profiles?.full_name} (${m.role})`),
          tasks: ((tasks.data ?? []) as any[]).map((t) => ({ title: t.title, status: t.status, priority: t.priority, due: t.due_date, assignee: t.assignee?.full_name ?? null })),
        },
        sources: [src('project', p.id, p.name, `/projects/${p.id}`)],
      }
    }
    case 'list_ideas': {
      let q = supabase.from('ideas_with_votes').select('id, title, pitch, status, tags, votes, effort, created_at').limit(Math.min(input.limit ?? 10, 25))
      if (input.status) q = q.eq('status', input.status)
      q = input.sort === 'newest' ? q.order('created_at', { ascending: false }) : q.order('votes', { ascending: false })
      const { data, error } = await q
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as any[]
      return { result: rows.map(({ id, ...r }) => r), sources: rows.map((i) => src('idea', i.id, i.title, `/ideas/${i.id}`)) }
    }
    case 'list_tasks': {
      let q = supabase.from('tasks').select('id, title, status, priority, due_date, project_id, game_id, assignee:assignee_id(full_name), project:project_id(name), game:game_id(name)').order('due_date', { ascending: true, nullsFirst: false }).limit(40)
      if (input.assignee) {
        const person = await findPerson(ctx, input.assignee)
        if (!person) return { result: { error: `No teammate matches "${input.assignee}"` }, sources: [] }
        q = q.eq('assignee_id', person.id)
      }
      if (input.status) q = q.eq('status', input.status)
      else if (!input.include_done) q = q.neq('status', 'done')
      if (input.project) {
        const p = await findProject(ctx, input.project)
        if (!p) return { result: { error: 'No project matches that name' }, sources: [] }
        q = q.eq('project_id', p.id)
      }
      if (input.due_within_days != null) q = q.lte('due_date', new Date(Date.now() + input.due_within_days * 864e5).toISOString().slice(0, 10))
      const { data, error } = await q
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as any[]
      const t = today()
      return {
        result: rows.map((r) => ({ title: r.title, status: r.status, priority: r.priority, due: r.due_date, overdue: !!r.due_date && r.due_date < t && r.status !== 'done', in: r.project?.name ?? r.game?.name, assignee: r.assignee?.full_name ?? 'unassigned' })),
        sources: rows.slice(0, 8).map((r) => src('task', r.id, r.title, r.project_id ? `/projects/${r.project_id}` : `/game/${r.game_id}`)),
      }
    }
    case 'list_hackathons': {
      let q = supabase.from('hackathons_with_status').select('id, name, organizer, theme, mode, prize_pool, starts_at, ends_at, registration_deadline, phase, participants, result').limit(20)
      if (input.phase) q = q.eq('phase', input.phase)
      q = input.phase === 'past' ? q.order('ends_at', { ascending: false }) : q.order('starts_at', { ascending: true })
      const { data, error } = await q
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as any[]
      return { result: rows.map(({ id, ...r }) => r), sources: rows.map((h) => src('hackathon', h.id, h.name, `/hackathons/${h.id}`)) }
    }
    case 'recent_messages': {
      const ch = await supabase.from('channels').select('id, name').ilike('name', cleanSearch(String(input.channel ?? '')).replace(/^#/, '')).limit(1).maybeSingle()
      if (!ch.data) return { result: { error: 'No accessible channel with that name' }, sources: [] }
      let q = supabase.from('messages').select('body, created_at, author:user_id(full_name)').eq('channel_id', ch.data.id).is('deleted_at', null).order('created_at', { ascending: false }).limit(Math.min(input.limit ?? 30, 60))
      if (input.since_hours) q = q.gte('created_at', new Date(Date.now() - input.since_hours * 36e5).toISOString())
      const { data, error } = await q
      if (error) throw new Error(error.message)
      return {
        result: ((data ?? []) as any[]).reverse().map((m) => ({ at: m.created_at, from: m.author?.full_name, text: m.body })),
        sources: [src('channel', ch.data.id, `#${ch.data.name}`, `/chat/${ch.data.id}`)],
      }
    }
    case 'team_workload': {
      const [people, tasks] = await Promise.all([
        supabase.from('profiles').select('id, full_name, team_role').eq('approved', true),
        supabase.from('tasks').select('assignee_id, due_date, status').neq('status', 'done').not('assignee_id', 'is', null),
      ])
      const t = today()
      const load = new Map<string, { open: number; overdue: number }>()
      for (const r of (tasks.data ?? []) as any[]) {
        const cur = load.get(r.assignee_id) ?? { open: 0, overdue: 0 }
        cur.open++
        if (r.due_date && r.due_date < t) cur.overdue++
        load.set(r.assignee_id, cur)
      }
      return {
        result: ((people.data ?? []) as any[]).map((p) => ({ name: p.full_name, role: p.team_role, open_tasks: load.get(p.id)?.open ?? 0, overdue: load.get(p.id)?.overdue ?? 0 })).sort((a, b) => a.open_tasks - b.open_tasks),
        sources: [],
      }
    }
    case 'create_idea': {
      const title = String(input.title ?? '').trim()
      if (title.length < 3) throw new Error('Idea needs a title')
      const { data, error } = await supabase.from('ideas').insert({
        title: title.slice(0, 120), pitch: input.pitch?.slice(0, 500) ?? null, problem: input.problem?.slice(0, 3000) ?? null,
        solution: input.solution?.slice(0, 3000) ?? null, tags: (input.tags ?? []).slice(0, 10),
        pros: (input.pros ?? []).slice(0, 20), cons: (input.cons ?? []).slice(0, 20),
      }).select('id, title').single()
      if (error) throw new Error(error.message)
      return { result: { created: true, title: data.title }, sources: [src('idea', data.id, data.title, `/ideas/${data.id}`)] }
    }
    case 'create_task': {
      const p = await findProject(ctx, String(input.project ?? ''))
      if (!p) return { result: { error: 'No project matches that name' }, sources: [] }
      let assignee: string | null = null
      if (input.assignee) {
        const person = await findPerson(ctx, input.assignee)
        if (!person) return { result: { error: `No teammate matches "${input.assignee}"` }, sources: [] }
        assignee = person.id
      }
      const { data, error } = await supabase.from('tasks').insert({
        project_id: p.id, title: String(input.title).slice(0, 200), description: input.description ?? null,
        assignee_id: assignee, due_date: input.due_date ?? null, priority: input.priority ?? 'medium', position: Date.now(),
      }).select('id, title').single()
      if (error) throw new Error(error.message)
      return { result: { created: true, title: data.title, project: p.name }, sources: [src('project', p.id, p.name, `/projects/${p.id}`)] }
    }
    default:
      return { result: { error: `Unknown tool ${name}` }, sources: [], error: true }
  }
}

/** Tool definitions in the OpenAI-compatible "function calling" format (Groq, Gemini, Ollama, OpenRouter, ...). */
export function toOpenAITools() {
  return TOOLS.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }))
}
