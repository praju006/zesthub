import { notFound } from 'next/navigation'
import { getWhiteboardSession } from '@/actions/whiteboard'
import { WhiteboardRoom } from '@/components/whiteboard-room'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const r = await getWhiteboardSession(id)
  if (!r.ok) notFound()
  return <WhiteboardRoom session={r.data.session} isHost={r.data.isHost} />
}
