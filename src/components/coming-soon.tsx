import Link from 'next/link'
import { Zee } from './zee'
import { PageHeader } from './ui'
import { btnGhost } from './styles'

export function ComingSoon({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <PageHeader title={title} />
      <div className="flex flex-col items-center gap-3 rounded-[24px] border border-line bg-white px-6 py-16 text-center">
        <Zee size={96} mood="thinking" />
        <h2 className="text-lg font-semibold">Not built yet</h2>
        <p className="max-w-md text-sm text-mute">{blurb}</p>
        <Link href="/" className={btnGhost}>Back to dashboard</Link>
      </div>
    </div>
  )
}
