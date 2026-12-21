import { signOut } from '@/actions/auth'
import { Zee } from '@/components/zee'
import { btnGhost } from '@/components/styles'

export const metadata = { title: 'Waiting for approval' }

export default function PendingPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-6">
      <div className="flex max-w-sm flex-col items-center gap-5 text-center">
        <div className="zh-float rounded-[28px] bg-sky-soft p-6"><Zee size={110} mood="thinking" /></div>
        <h1 className="text-2xl font-semibold tracking-tight">Waiting for approval</h1>
        <p className="text-[15px] text-mute">Your account is created. An admin needs to approve it before you can enter the workspace. Check back soon.</p>
        <form action={signOut}><button className={btnGhost}>Sign out</button></form>
      </div>
    </main>
  )
}
