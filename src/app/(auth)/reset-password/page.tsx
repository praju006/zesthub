import { AuthShell } from '@/components/auth-shell'
import { ResetForm } from '@/components/auth-forms'

export const metadata = { title: 'New password' }

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password">
      <ResetForm />
    </AuthShell>
  )
}
