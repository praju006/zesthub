import { listProjects } from '@/actions/projects'
import { listMembers } from '@/actions/profile'
import { ProjectsApp } from '@/components/projects-app'
import { EmptyState } from '@/components/ui'

export default async function Projects({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams
  const [r, m] = await Promise.all([listProjects(), listMembers()])
  if (!r.ok) return <EmptyState title="Couldn't load projects" hint={r.error} />
  return <ProjectsApp initial={r.data} members={m.ok ? (m.data as any[]) : []} openNew={sp.new === '1'} />
}
