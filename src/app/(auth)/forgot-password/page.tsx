import { AuthShell } from '@/components/auth-shell'
import { ForgotForm } from '@/components/auth-forms'

export const metadata = { title: 'Forgot password' }

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we will send you a reset link.">
      <ForgotForm />
    </AuthShell>
  )
}
