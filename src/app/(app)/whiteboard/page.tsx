import { listWhiteboardSessions } from '@/actions/whiteboard'
import { WhiteboardList } from '@/components/whiteboard-list'
import { EmptyState } from '@/components/ui'

export default async function Page() {
  const r = await listWhiteboardSessions()
  if (!r.ok) return <EmptyState title="Couldn't load sessions" hint={r.error} />
  return <WhiteboardList initial={r.data} />
}
