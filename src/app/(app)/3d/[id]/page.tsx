import { notFound } from 'next/navigation'
import { get3dAsset } from '@/actions/assets'
import { AssetDetail } from '@/components/asset-detail'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const r = await get3dAsset(id)
  if (!r.ok) notFound()
  return <AssetDetail {...r.data} />
}
