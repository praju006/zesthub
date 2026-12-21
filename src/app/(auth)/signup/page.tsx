import { AuthShell } from '@/components/auth-shell'
import { SignupForm } from '@/components/auth-forms'

export const metadata = { title: 'Sign up' }

export default function SignupPage() {
  return (
    <AuthShell title="Join ZestHub" subtitle="Create your account. New members are approved by an admin.">
      <SignupForm />
    </AuthShell>
  )
}
