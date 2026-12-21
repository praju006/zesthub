import { redirect } from 'next/navigation'
import { getSessionProfile } from '@/lib/auth'
import { OnboardingForm } from '@/components/onboarding-form'

export const metadata = { title: 'Welcome' }

export default async function OnboardingPage() {
  const session = await getSessionProfile()
  if (!session) redirect('/login')
  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-6 py-10">
      <OnboardingForm defaultName={session.profile.full_name ?? ''} defaultAvatar={session.profile.avatar_url} />
    </main>
  )
}
