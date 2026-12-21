'use server'

import { randomBytes } from 'node:crypto'
import { hashToken } from '@/lib/token'
import { z } from 'zod'
import { memberCtx } from '@/lib/auth'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

export async function listApiTokens() {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    return unwrap(await supabase.from('api_tokens').select('id, name, last4, created_at, last_used_at').is('revoked_at', null).order('created_at', { ascending: false })) as any[]
  })
}

/** Returns the plaintext token ONCE. */
export async function createApiToken(name: string) {
  return guarded(async () => {
    const { supabase, user } = await memberCtx()
    const n = z.string().trim().min(1, 'Name the token').max(60).parse(name)
    const token = `zh_${randomBytes(32).toString('base64url')}`
    unwrapOk(await supabase.from('api_tokens').insert({ user_id: user.id, name: n, token_hash: hashToken(token), last4: token.slice(-4) }))
    return token
  })
}

export async function revokeApiToken(id: string) {
  return guarded(async () => {
    const { supabase } = await memberCtx()
    unwrapOk(await supabase.from('api_tokens').update({ revoked_at: new Date().toISOString() }).eq('id', id))
  })
}
