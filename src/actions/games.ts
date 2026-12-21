'use server'

import { z } from 'zod'
import { memberCtx, writerCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const stage = z.enum(['concept', 'prototype', 'alpha', 'beta', 'released'])
const severity = z.enum(['low', 'medium', 'high', 'critical'])
const bugStatus = z.enum(['open', 'in_progress', 'fixed', 'wont_fix'])

export async function listGames(f: { stage?: z.infer<typeof stage>; engine?: string } = {}) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    let q = supabase.from('games').select('*, owner:owner_id(id, full_name, avatar_url)').order('updated_at', { ascending: false })
    if (f.stage) q = q.eq('stage', stage.parse(f.stage))
    if (f.engine) q = q.eq('engine', f.engine)
    return unwrap(await q) as any[]
  })
}

export async function getGame(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    const [game, builds, feedback, bugs, tasks] = await Promise.all([
      supabase.from('games').select('*, owner:owner_id(id, full_name, avatar_url)').eq('id', id).single(),
      supabase.from('game_builds').select('*, uploader:uploaded_by(id, full_name)').eq('game_id', id).order('created_at', { ascending: false }),
      supabase.from('playtest_feedback').select('*, author:author_id(id, full_name, avatar_url)').eq('game_id', id).order('created_at', { ascending: false }),
      supabase.from('bugs').select('*, assignee:assignee_id(id, full_name, avatar_url)').eq('game_id', id).order('created_at', { ascending: false }),
      supabase.from('tasks').select('*, assignee:assignee_id(id, full_name, avatar_url)').eq('game_id', id).order('position'),
    ])
    return {
      game: unwrap(game) as any,
      builds: unwrap(builds) as any[],
      feedback: unwrap(feedback) as any[],
      bugs: unwrap(bugs) as any[],
      tasks: unwrap(tasks) as any[],
    }
  })
}

const gameInput = z.object({
  name: z.string().trim().min(2, 'Name your game').max(100),
  engine: z.string().max(30).nullish(),
  genre: z.string().max(40).nullish(),
  stage: stage.default('concept'),
  platforms: z.array(z.string().max(20)).max(10).default([]),
  cover_path: z.string().nullish(),
  pitch: z.string().max(2000).nullish(),
  core_loop: z.string().max(2000).nullish(),
  project_id: z.string().uuid().nullish(),
})

export async function createGame(input: z.input<typeof gameInput>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    return unwrap(await supabase.from('games').insert(gameInput.parse(input)).select('id').single()).id as string
  })
}

export async function updateGame(id: string, input: Partial<z.input<typeof gameInput>>) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('games').update(gameInput.partial().parse(input)).eq('id', id))
  })
}

export async function saveDesignDoc(id: string, markdown: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('games').update({ design_doc: z.string().max(200000).parse(markdown) }).eq('id', id))
  })
}

export async function saveRoadmap(id: string, roadmap: { title: string; date?: string; done?: boolean }[]) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('games').update({ roadmap }).eq('id', id))
  })
}

export async function addGameBuild(gameId: string, input: { version: string; file_path: string; file_size?: number | null; notes?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({ version: z.string().trim().min(1).max(30), file_path: z.string().min(1), file_size: z.number().nullish(), notes: z.string().max(1000).nullish() }).parse(input)
    unwrapOk(await supabase.from('game_builds').insert({ game_id: gameId, ...v }))
  })
}

export async function addPlaytestFeedback(gameId: string, input: { rating?: number | null; kind: 'bug' | 'feature' | 'praise' | 'balance' | 'other'; body: string; build_id?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({
      rating: z.number().int().min(1).max(5).nullish(),
      kind: z.enum(['bug', 'feature', 'praise', 'balance', 'other']),
      body: z.string().trim().min(2, 'Write some feedback').max(3000),
      build_id: z.string().uuid().nullish(),
    }).parse(input)
    unwrapOk(await supabase.from('playtest_feedback').insert({ game_id: gameId, ...v }))
  })
}

export async function createBug(gameId: string, input: { title: string; description?: string | null; severity?: z.infer<typeof severity>; assignee_id?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().max(3000).nullish(),
      severity: severity.default('medium'),
      assignee_id: z.string().uuid().nullish(),
    }).parse(input)
    return unwrap(await supabase.from('bugs').insert({ game_id: gameId, ...v }).select('*').single()) as any
  })
}

export async function updateBug(id: string, input: { status?: z.infer<typeof bugStatus>; severity?: z.infer<typeof severity>; assignee_id?: string | null; title?: string; description?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({
      status: bugStatus.optional(), severity: severity.optional(), assignee_id: z.string().uuid().nullish(),
      title: z.string().trim().min(3).max(160).optional(), description: z.string().max(3000).nullish(),
    }).parse(input)
    unwrapOk(await supabase.from('bugs').update(v).eq('id', id))
  })
}

export async function listGameJams() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('game_jams').select('*').order('starts_at', { ascending: true, nullsFirst: false })) as any[]
  })
}

export async function createGameJam(input: { name: string; url?: string | null; theme?: string | null; notes?: string | null; starts_at?: string | null; ends_at?: string | null }) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    const v = z.object({
      name: z.string().trim().min(2).max(120), url: z.string().url().nullish(), theme: z.string().max(200).nullish(),
      notes: z.string().max(2000).nullish(), starts_at: z.string().nullish(), ends_at: z.string().nullish(),
    }).parse(input)
    unwrapOk(await supabase.from('game_jams').insert(v))
  })
}

export async function deleteGame(id: string) {
  return guarded(async () => {
    const { supabase } = await writerCtx()
    unwrapOk(await supabase.from('games').delete().eq('id', id))
  })
}
