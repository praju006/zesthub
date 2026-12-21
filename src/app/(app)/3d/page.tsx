import { list3dAssets } from '@/actions/assets'
import { AssetsApp } from '@/components/assets-app'
import { EmptyState } from '@/components/ui'

export default async function Page() {
  const r = await list3dAssets()
  if (!r.ok) return <EmptyState title="Couldn't load assets" hint={r.error} />
  return <AssetsApp initial={r.data} />
}
