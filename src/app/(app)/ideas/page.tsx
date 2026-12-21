import { listIdeas } from '@/actions/ideas'
import { IdeasApp } from '@/components/ideas-app'
import { EmptyState } from '@/components/ui'

export default async function Ideas({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams
  const r = await listIdeas()
  if (!r.ok) return <EmptyState title="Couldn't load ideas" hint={r.error} />
  return <IdeasApp initial={r.data} openNew={sp.new === '1'} />
}
