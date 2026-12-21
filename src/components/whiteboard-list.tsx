'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PenTool, Plus } from 'lucide-react'
import { Avatar, Badge, EmptyState, PageHeader } from './ui'
import { useToast } from './toast'
import { useApp } from './app-context'
import { btnPrimary, card, input } from './styles'
import { fmtDate } from '@/lib/cn'
import { createWhiteboardSession } from '@/actions/whiteboard'

export function WhiteboardList({ initial }: { initial: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const { me } = useApp()
  const [title, setTitle] = useState('')
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title="Whiteboard" subtitle="Live sketch sessions with the team." />
      {me.role !== 'guest' && (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await createWhiteboardSession(title); if (!r.ok) return toast(r.error, 'error'); router.push(`/whiteboard/${r.data}`) }}>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Session title, e.g. Sprint kickoff" />
          <button className={`${btnPrimary} shrink-0`}><Plus size={16} /> Start</button>
        </form>
      )}
      {initial.length === 0 ? <EmptyState title="No sessions yet" hint="Start one and share the link with your team." /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {initial.map((s) => (
            <li key={s.id}><Link href={`/whiteboard/${s.id}`} className={`${card} flex items-center gap-3 p-4 hover:border-sky-deep/30`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-soft text-sky-deep"><PenTool size={18} /></span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.title}</p><p className="flex items-center gap-1.5 text-xs text-mute"><Avatar name={s.host?.full_name} src={s.host?.avatar_url} size={16} />{s.host?.full_name} · {fmtDate(s.started_at)}</p></div>
              <Badge tone={s.status === 'ended' ? 'grey' : 'green'}>{s.status === 'ended' ? 'Ended' : 'Live'}</Badge>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  )
}
