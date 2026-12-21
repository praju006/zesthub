import { listHackathons } from '@/actions/hackathons'
import { HackathonsApp } from '@/components/hackathons-app'
import { EmptyState } from '@/components/ui'

export default async function Page() {
  const r = await listHackathons()
  if (!r.ok) return <EmptyState title="Couldn't load hackathons" hint={r.error} />
  return <HackathonsApp initial={r.data} />
}
