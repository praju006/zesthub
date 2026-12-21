import { AuthShell } from '@/components/auth-shell'
import { LoginForm } from '@/components/auth-forms'
import { safeNext } from '@/lib/utils'

export const metadata = { title: 'Log in' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams
  return (
    <AuthShell title="Welcome back" subtitle="Log in to your team workspace.">
      <LoginForm next={safeNext(sp.next)} error={sp.error} />
    </AuthShell>
  )
}
