import { Skeleton } from '@/components/ui'
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <Skeleton className="h-9 w-72" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-[20px]" />)}</div>
      <Skeleton className="h-64 rounded-[20px]" />
    </div>
  )
}
