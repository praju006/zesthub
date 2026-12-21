
'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getSessionProfile } from '@/lib/auth'
import { fail, ok, errMsg, type ActionResult } from '@/lib/action'
import { safeNext } from '@/lib/utils'

type FormState = ActionResult<{ message?: string }> | null

async function siteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (await headers()).get('origin') ??
    'http://localhost:3000'
  )
}

const email = z.string().trim().toLowerCase().email('Enter a valid email')
const password = z.string().min(8, 'Password must be at least 8 characters')

/** SIGN UP */
export async function signUpWithEmail(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, 'Enter your name'),
      email,
      password,
    })
    .safeParse(Object.fromEntries(formData))

  if (!parsed.success) {
    return fail(parsed.error.issues[0].message)
  }

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/`,
    },
  })

  if (error) {
    console.error('SIGNUP ERROR:', error.message)
    return fail(error.message)
  }

  if (data.session) redirect('/')

  return ok({
    message: 'Check your inbox to verify your email, then sign in.',
  })
}

/** EMAIL LOGIN */
export async function signInWithEmail(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  console.log('========== LOGIN DEBUG START ==========')

  const rawEmail = formData.get('email')
  const rawPassword = formData.get('password')
  const rawNext = formData.get('next')

  console.log('EMAIL FIELD RECEIVED:', typeof rawEmail === 'string' && rawEmail.length > 0)
  console.log('PASSWORD FIELD RECEIVED:', typeof rawPassword === 'string' && rawPassword.length > 0)
  console.log('NEXT FIELD:', rawNext)

  const parsed = z
    .object({
      email,
      password: z.string().min(1, 'Enter your password'),
      next: z.string().optional(),
    })
    .safeParse(Object.fromEntries(formData))

  if (!parsed.success) {
    console.error('LOGIN VALIDATION ERROR:', parsed.error.flatten())
    return fail(parsed.error.issues[0].message)
  }

  const supabase = await createClient()

  console.log('ATTEMPTING SUPABASE LOGIN:', parsed.data.email)

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    console.error('SUPABASE LOGIN FAILED:', {
      message: error.message,
      status: error.status,
      code: error.code,
    })

    return fail(error.message)
  }

  console.log('SUPABASE LOGIN SUCCESS:', {
    userId: data.user?.id,
    email: data.user?.email,
    sessionCreated: !!data.session,
  })

  // Verify that the session can be read after login.
  const { data: sessionData, error: sessionError } =
    await supabase.auth.getUser()

  console.log('SESSION VERIFICATION:', {
    authenticated: !!sessionData.user,
    error: sessionError?.message ?? null,
  })

  if (sessionError || !sessionData.user) {
    return fail('Login succeeded but session verification failed. Please try again.')
  }

  const destination = safeNext(parsed.data.next)

  console.log('REDIRECT DESTINATION:', destination)
  console.log('========== LOGIN DEBUG END ==========')

  redirect(destination)
}

/** MAGIC LINK */
export async function signInWithMagicLink(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = z
    .object({ email })
    .safeParse(Object.fromEntries(formData))

  if (!parsed.success) {
    return fail(parsed.error.issues[0].message)
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/`,
    },
  })

  if (error) return fail(error.message)

  return ok({ message: 'Magic link sent. Check your inbox.' })
}

/** GOOGLE LOGIN */
export async function signInWithGoogle() {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${await siteUrl()}/auth/callback?next=/`,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  })

  if (error || !data.url) {
    redirect(
      `/login?error=${encodeURIComponent(
        error?.message ?? 'Google sign-in failed'
      )}`
    )
  }

  redirect(data.url)
}

/** PASSWORD RESET REQUEST */
export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = z
    .object({ email })
    .safeParse(Object.fromEntries(formData))

  if (!parsed.success) {
    return fail(parsed.error.issues[0].message)
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    }
  )

  if (error) return fail(error.message)

  return ok({
    message: 'If that email exists, a reset link is on its way.',
  })
}

/** UPDATE PASSWORD */
export async function updatePassword(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = z
    .object({ password })
    .safeParse(Object.fromEntries(formData))

  if (!parsed.success) {
    return fail(parsed.error.issues[0].message)
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (error) return fail(error.message)

  redirect('/')
}

/** LOGOUT */
export async function signOut() {
  const supabase = await createClient()

  await supabase.auth.signOut()

  redirect('/login')
}

/** ONBOARDING */
const onboardingSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your name').max(80),
  team_role: z.enum([
    'Developer',
    '3D Artist',
    'Game Dev',
    'Designer',
    'Project Manager',
    'Other',
  ]),
  skills: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  avatar_url: z.string().url().nullish(),
  bio: z.string().max(300).nullish(),
})

export async function completeOnboarding(
  input: z.input<typeof onboardingSchema>
): Promise<ActionResult> {
  try {
    const session = await getSessionProfile()

    if (!session) return fail('Please sign in')

    const v = onboardingSchema.parse(input)

    const supabase = await createClient()

    const { error } = await supabase
      .from('profiles')
      .update({
        ...v,
        avatar_url: v.avatar_url ?? session.profile.avatar_url,
        onboarded: true,
      })
      .eq('id', session.user.id)

    if (error) return fail(error.message)

    return ok(undefined)
  } catch (e) {
    return fail(errMsg(e))
  }
}
