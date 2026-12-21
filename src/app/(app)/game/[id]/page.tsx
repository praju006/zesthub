import { notFound } from 'next/navigation'
import { getGame } from '@/actions/games'
import { listMembers } from '@/actions/profile'
import { GameDetail } from '@/components/game-detail'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const [r, m] = await Promise.all([getGame(id), listMembers()])
  if (!r.ok) notFound()
  return <GameDetail {...r.data} members={m.ok ? (m.data as any[]) : []} />
}
