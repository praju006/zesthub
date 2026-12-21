import { listGames } from '@/actions/games'
import { GamesApp } from '@/components/games-app'
import { EmptyState } from '@/components/ui'

export default async function Page() {
  const r = await listGames()
  if (!r.ok) return <EmptyState title="Couldn't load games" hint={r.error} />
  return <GamesApp initial={r.data} />
}
