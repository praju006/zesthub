'use server'

import { z } from 'zod'
import { adminCtx } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { guarded, unwrap, unwrapOk } from '@/lib/action'

const role = z.enum(['admin', 'member', 'guest'])

export async function listPendingMembers() {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    return unwrap(
      await supabase.from('profiles').select('id, email, full_name, avatar_url, created_at')
        .eq('approved', false).order('created_at'),
    )
  })
}

export async function approveMember(userId: string, r: z.infer<typeof role> = 'member') {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    unwrapOk(await supabase.from('profiles').update({ approved: true, role: role.parse(r) }).eq('id', userId))
  })
}

export async function rejectMember(userId: string) {
  return guarded(async () => {
    await adminCtx()
    const admin = createAdminClient()
    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) throw new Error(error.message)
  })
}

export async function setMemberRole(userId: string, r: z.infer<typeof role>) {
  return guarded(async () => {
    const { supabase, user } = await adminCtx()
    if (userId === user.id) throw new Error("You can't change your own role")
    unwrapOk(await supabase.from('profiles').update({ role: role.parse(r) }).eq('id', userId))
  })
}

export async function inviteMember(emailInput: string, r: z.infer<typeof role> = 'member') {
  return guarded(async () => {
    const { supabase, user } = await adminCtx()
    const email = z.string().trim().toLowerCase().email().parse(emailInput)
    unwrapOk(await supabase.from('invites').insert({ email, role: role.parse(r), invited_by: user.id }))
    // Optional: also email them an invite link (works for brand-new emails).
    const admin = createAdminClient()
    await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? ''}/auth/callback?next=/`,
    })
  })
}

export async function listInvites() {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    return unwrap(await supabase.from('invites').select('*').is('accepted_at', null).order('created_at', { ascending: false }))
  })
}

export async function revokeInvite(id: string) {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    unwrapOk(await supabase.from('invites').delete().eq('id', id))
  })
}

export async function listAllowedDomains() {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    return unwrap(await supabase.from('allowed_domains').select('*').order('domain'))
  })
}

export async function addAllowedDomain(domain: string) {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    const d = z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter a valid domain').parse(domain)
    unwrapOk(await supabase.from('allowed_domains').insert({ domain: d }))
  })
}

export async function removeAllowedDomain(domain: string) {
  return guarded(async () => {
    const { supabase } = await adminCtx()
    unwrapOk(await supabase.from('allowed_domains').delete().eq('domain', domain))
  })
}
