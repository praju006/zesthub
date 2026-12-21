
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth',
]

const isPublic = (path: string) =>
  PUBLIC_PATHS.some(
    (item) => path === item || path.startsWith(item + '/')
  )

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },

        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value)
          })

          response = NextResponse.next({ request })

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    }
  )

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) {
    console.error('Authentication error:', error.message)
  }

  const path = request.nextUrl.pathname

  if (path.startsWith('/api')) {
    return response
  }

  const redirectTo = (destination: string) => {
    const url = request.nextUrl.clone()
    url.pathname = destination
    url.search = ''

    const redirectResponse = NextResponse.redirect(url)

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })

    return redirectResponse
  }

  if (!user) {
    if (isPublic(path)) return response
    return redirectTo('/login')
  }

  if (path.startsWith('/auth') || path === '/reset-password') {
    return response
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('approved, onboarded')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Profile fetch error:', profileError.message)
    return response
  }

  if (!profile || !profile.approved) {
    return path === '/pending'
      ? response
      : redirectTo('/pending')
  }

  if (!profile.onboarded) {
    return path === '/onboarding'
      ? response
      : redirectTo('/onboarding')
  }

  if (
    isPublic(path) ||
    path === '/pending' ||
    path === '/onboarding'
  ) {
    return redirectTo('/')
  }

  return response
}
