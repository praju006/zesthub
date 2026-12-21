
import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type Profile = {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  role: 'admin' | 'member' | 'guest'
  team_role: string | null
  skills: string[]
  bio: string | null
  approved: boolean
  onboarded: boolean
}

/** Current user + profile (cached per request). Null when signed out. */
export const getSessionProfile = cache(async () => {
  console.log('===== SESSION PROFILE DEBUG START =====')

  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  console.log('SERVER AUTH:', {
    hasUser: !!user,
    authError: authError?.message ?? null,
  })

  if (!user) {
    console.log('SESSION PROFILE RESULT: No authenticated user')
    console.log('===== SESSION PROFILE DEBUG END =====')
    return null
  }

  const { data, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  console.log('PROFILE QUERY:', {
    profileFound: !!data,
    profileError: profileError?.message ?? null,
    profileErrorCode: profileError?.code ?? null,
  })

  if (!data) {
    console.log('SESSION PROFILE RESULT: Profile missing or inaccessible')
    console.log('===== SESSION PROFILE DEBUG END =====')
    return null
  }

  console.log('PROFILE STATUS:', {
    approved: data.approved,
    onboarded: data.onboarded,
    role: data.role,
  })

  console.log('===== SESSION PROFILE DEBUG END =====')

  return { user, profile: data as Profile }
})

async function ctx(level: 'member' | 'writer' | 'admin') {
  const session = await getSessionProfile()

  if (!session) throw new Error('Please sign in')

  const { profile, user } = session

  if (!profile.approved) {
    throw new Error('Your account is waiting for admin approval')
  }

  if (level !== 'member' && profile.role === 'guest') {
    throw new Error('Guests have read-only access')
  }

  if (level === 'admin' && profile.role !== 'admin') {
    throw new Error('Admins only')
  }

  const supabase = await createClient()

  return { supabase, user, profile }
}

export const memberCtx = () => ctx('member')
export const writerCtx = () => ctx('writer')
export const adminCtx = () => ctx('admin')
