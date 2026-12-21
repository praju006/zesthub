import Link from 'next/link'
import { listNotifications } from '@/actions/notifications'
import { Avatar, EmptyState, PageHeader } from '@/components/ui'
import { MarkAllRead } from '@/components/mark-all-read'
import { cn, timeAgo } from '@/lib/cn'

export default async function Notifications() {
  const r = await listNotifications({ limit: 60 })
  if (!r.ok) return <EmptyState title="Couldn't load notifications" hint={r.error} />
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title="Notifications" actions={<MarkAllRead />} />
      {r.data.length === 0 ? (
        <EmptyState title="You're all caught up" hint="Mentions, assignments and approvals will land here." />
      ) : (
        <ul className="overflow-hidden rounded-[20px] border border-line bg-white">
          {r.data.map((n) => (
            <li key={n.id} className="border-b border-line last:border-0">
              <Link href={n.href ?? '#'} className={cn('flex items-start gap-3 px-4 py-3.5 hover:bg-canvas', !n.read_at && 'bg-sky-soft/50')}>
                <Avatar name={n.actor?.full_name} src={n.actor?.avatar_url} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{n.title}</p>
                  {n.body && <p className="truncate text-[13px] text-mute">{n.body}</p>}
                </div>
                <span className="text-xs text-mute">{timeAgo(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
