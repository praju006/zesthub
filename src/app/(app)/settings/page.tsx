import { getMe } from '@/actions/profile'
import { listAllowedDomains, listInvites, listPendingMembers } from '@/actions/team'
import { listMembers } from '@/actions/profile'
import { listApiTokens } from '@/actions/api-tokens'
import { SettingsApp } from '@/components/settings-app'
import { EmptyState } from '@/components/ui'

export default async function Page() {
  const me = await getMe()
  if (!me.ok) return <EmptyState title="Couldn't load settings" hint={me.error} />
  const admin = me.data.role === 'admin'
  const [pending, invites, domains, members] = admin
    ? await Promise.all([listPendingMembers(), listInvites(), listAllowedDomains(), listMembers()])
    : [null, null, null, null]
  const tokens = await listApiTokens()
  return (
    <SettingsApp
      tokens={tokens.ok ? tokens.data : []}
      siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? ''}
      me={me.data}
      admin={admin}
      pending={pending?.ok ? (pending.data as any[]) : []}
      invites={invites?.ok ? (invites.data as any[]) : []}
      domains={domains?.ok ? (domains.data as any[]) : []}
      members={members?.ok ? (members.data as any[]) : []}
    />
  )
}
