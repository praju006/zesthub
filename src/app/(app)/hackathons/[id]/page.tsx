import { notFound } from 'next/navigation'
import { getHackathon } from '@/actions/hackathons'
import { HackathonDetail } from '@/components/hackathon-detail'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const r = await getHackathon(id)
  if (!r.ok) notFound()
  return <HackathonDetail {...r.data} />
}
