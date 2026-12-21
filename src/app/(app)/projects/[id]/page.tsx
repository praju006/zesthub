import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { getProject } from '@/actions/projects'
import { listMembers } from '@/actions/profile'
import { ProjectBoard } from '@/components/project-board'
import { Avatar, Badge, StatusBadge } from '@/components/ui'
import { fmtDate } from '@/lib/cn'

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const r = await getProject(id)
  if (!r.ok) notFound()
  const m = await listMembers()
  const { project: p, tasks, channelId } = r.data

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
      <div>
        <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-[13px] text-mute hover:text-ink"><ChevronLeft size={14} /> Projects</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{p.name}</h1>
              <StatusBadge status={p.status} />
              <Badge tone="blue">{p.category}</Badge>
            </div>
            {p.description && <p className="mt-1.5 max-w-2xl text-sm text-mute">{p.description}</p>}
            <p className="mt-2 text-[13px] text-mute">{p.client ? `${p.client} · ` : ''}{p.deadline ? `Due ${fmtDate(p.deadline)}` : 'No deadline'}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {(p.project_members ?? []).map((pm: any) => <Avatar key={pm.user_id} name={pm.profiles?.full_name} src={pm.profiles?.avatar_url} size={32} className="rounded-full ring-2 ring-white" />)}
            </div>
            {channelId && <Link href={`/chat?channel=${channelId}`} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium hover:bg-canvas">Project chat</Link>}
          </div>
        </div>
        {(p.tech_stack ?? []).length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{p.tech_stack.map((t: string) => <Badge key={t}>{t}</Badge>)}</div>}
      </div>
      <ProjectBoard projectId={p.id} initial={tasks} members={m.ok ? (m.data as any[]) : []} />
    </div>
  )
}
