import { listMembers } from '@/actions/profile'
import { Avatar, Badge, EmptyState, PageHeader } from '@/components/ui'
import { card } from '@/components/styles'
import { OnlineDot } from '@/components/online-dot'

export default async function Team() {
  const r = await listMembers()
  if (!r.ok) return <EmptyState title="Couldn't load the team" hint={r.error} />
  const members = r.data as any[]
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader title="Team" subtitle={`${members.length} ${members.length === 1 ? 'person' : 'people'} at Zest Sketchpad`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <div key={m.id} className={`${card} flex flex-col gap-3 p-5`}>
            <div className="flex items-center gap-3">
              <OnlineDot id={m.id}><Avatar name={m.full_name} src={m.avatar_url} size={44} /></OnlineDot>
              <div className="min-w-0">
                <p className="truncate font-semibold">{m.full_name ?? m.email}</p>
                <p className="truncate text-[13px] text-mute">{m.team_role ?? 'Team member'}</p>
              </div>
              {m.role === 'admin' && <Badge tone="purple" className="ml-auto">Admin</Badge>}
            </div>
            {m.bio && <p className="text-sm text-[#3c4043]">{m.bio}</p>}
            {m.skills?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {m.skills.map((s: string) => <Badge key={s} tone="blue">{s}</Badge>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
