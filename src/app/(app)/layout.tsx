import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { AppShell } from '@/components/app-shell'
import { getSessionProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSessionProfile()
  if (!session) redirect('/login')
  const { profile } = session
  if (!profile.approved) redirect('/pending')
  if (!profile.onboarded) redirect('/onboarding')

  const supabase = await createClient()
  const [notif, unread] = await Promise.all([
    supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
    supabase.rpc('unread_counts'),
  ])
  const chatUnread = ((unread.data ?? []) as { unread: number }[]).reduce((a, u) => a + Number(u.unread), 0)

  return (
    <AppShell
      me={{ id: profile.id, name: profile.full_name ?? profile.email, email: profile.email, avatar: profile.avatar_url, role: profile.role }}
      unreadNotifications={notif.count ?? 0}
      unreadChat={chatUnread}
    >
      {children}
    </AppShell>
  )
}
