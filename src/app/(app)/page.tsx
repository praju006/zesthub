import { loadBoard } from '@/actions/leads'
import { Suspense } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarClock, CheckCircle2, FolderKanban, Lightbulb, Trophy } from 'lucide-react'
import { getDashboard, } from '@/actions/dashboard'
import { generateDailyBrief } from '@/actions/zestbot'
import { Avatar, Badge, EmptyState, Skeleton, StatusBadge } from '@/components/ui'
import { Zee } from '@/components/zee'
import { Markdown } from '@/components/markdown'
import { card } from '@/components/styles'
import { fmtDate, timeAgo } from '@/lib/cn'

async function LeadPreview() {
  const result = await loadBoard()
  if (!result.ok) return null
  const rows = result.data.rows
  return <Link href="/leads" className={card+' flex items-center justify-between gap-3 p-5 hover:border-sky-deep'}>
    <div className="min-w-0"><h2 className="font-semibold">Client leads · {rows.length}</h2>
    <p className="truncate text-sm text-mute">{rows.length ? rows.slice(0,3).map(r=>r.title+' · '+r.stage).join('  /  ') : 'Add opportunities, request drafts and track follow-ups.'}</p></div>
    <ArrowRight size={18} className="shrink-0"/>
  </Link>
}

async function Brief() {
  const r = await generateDailyBrief()
  return (
    <div className="min-w-0 flex-1 text-sm">
      {r.ok ? <Markdown text={r.data} /> : <p className="text-mute">Brief unavailable right now: {r.error}</p>}
    </div>
  )
}

const daysUntil = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / 864e5)

export default async function Dashboard() {
  const res = await getDashboard()
  if (!res.ok) return <EmptyState title="Couldn't load the dashboard" hint={res.error} />
  const d = res.data

  const stats = [
    { label: 'Active projects', value: d.stats.activeProjects, icon: FolderKanban, href: '/projects' },
    { label: 'Open ideas', value: d.stats.openIdeas, icon: Lightbulb, href: '/ideas' },
    { label: 'Upcoming hackathons', value: d.stats.upcomingHackathons, icon: Trophy, href: '/hackathons' },
    { label: 'My tasks due this week', value: d.stats.dueThisWeek, icon: CheckCircle2, href: '/projects' },
  ]

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight md:text-[32px]">Good to see you, {d.greetingName}</h1>
        <p className="text-sm text-mute">Here&apos;s what&apos;s happening at Zest Sketchpad.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`${card} flex flex-col gap-3 p-4 transition hover:border-sky-deep/30`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-soft text-sky-deep"><s.icon size={18} /></span>
            <div>
              <p className="text-3xl font-semibold tracking-tight">{s.value}</p>
              <p className="text-[13px] text-mute">{s.label}</p>
            </div>
          </Link>
        ))}
      </div>

      <Suspense fallback={null}><LeadPreview /></Suspense>
      <div className={`${card} flex gap-4 bg-sky-soft/60 p-5`}>
        <Zee size={48} head mood="happy" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[13px] font-semibold text-sky-deep">ZestBot daily brief</p>
          <Suspense fallback={<div className="flex flex-col gap-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>}>
            <Brief />
          </Suspense>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={`${card} flex flex-col gap-3 p-5 lg:col-span-2`}>
          <h2 className="font-semibold">My tasks</h2>
          {d.myTasks.length === 0 ? (
            <EmptyState title="Nothing assigned to you" hint="Tasks assigned to you will show up here." />
          ) : (
            <ul className="divide-y divide-line">
              {d.myTasks.map((t) => (
                <li key={t.id}>
                  <Link href={t.project ? `/projects/${t.project.id}` : '/projects'} className="flex items-center gap-3 py-3 hover:opacity-80">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.title}</p>
                      <p className="truncate text-xs text-mute">{t.project?.name ?? t.game?.name ?? 'No project'} · {fmtDate(t.due_date)}</p>
                    </div>
                    <StatusBadge status={t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Online now</h2>
          {d.recentlyActive.length === 0 ? (
            <p className="text-sm text-mute">Nobody active in the last 5 minutes.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {d.recentlyActive.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm">
                  <Avatar name={p.full_name} src={p.avatar_url} size={28} online />
                  {p.full_name}
                </li>
              ))}
            </ul>
          )}
          {d.nextHackathon && (
            <div className="mt-2 rounded-2xl bg-ink p-4 text-white">
              <p className="flex items-center gap-1.5 text-xs text-white/60"><Trophy size={13} /> Next hackathon</p>
              <p className="mt-1 font-semibold">{d.nextHackathon.name}</p>
              {d.nextHackathon.starts_at && (
                <p className="mt-2 text-2xl font-semibold text-sky">{Math.max(0, daysUntil(d.nextHackathon.starts_at))}<span className="ml-1 text-sm font-normal text-white/60">days to go</span></p>
              )}
            </div>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="flex items-center gap-2 font-semibold"><CalendarClock size={16} /> Upcoming deadlines</h2>
          {d.deadlines.length === 0 ? <p className="text-sm text-mute">No deadlines ahead.</p> : (
            <ul className="flex flex-col gap-3">
              {d.deadlines.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="flex items-center justify-between gap-2 text-sm hover:opacity-80">
                    <span className="truncate font-medium">{p.name}</span>
                    <Badge tone={daysUntil(p.deadline) <= 3 ? 'red' : 'grey'}>{fmtDate(p.deadline)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Top ideas</h2>
            <Link href="/ideas" className="flex items-center gap-1 text-xs font-medium text-sky-deep">All <ArrowRight size={12} /></Link>
          </div>
          {d.topIdeas.length === 0 ? <p className="text-sm text-mute">No open ideas yet.</p> : (
            <ul className="flex flex-col gap-3">
              {d.topIdeas.map((i) => (
                <li key={i.id} className="flex items-center gap-3 text-sm">
                  <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-sky-soft px-1.5 text-xs font-semibold text-sky-deep">{i.votes}</span>
                  <span className="truncate">{i.title}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3 p-5`}>
          <h2 className="font-semibold">Recent activity</h2>
          {d.activity.length === 0 ? <p className="text-sm text-mute">No activity yet.</p> : (
            <ul className="flex flex-col gap-3">
              {d.activity.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-start gap-2.5 text-[13px]">
                  <Avatar name={a.actor?.full_name} src={a.actor?.avatar_url} size={24} />
                  <p className="min-w-0 flex-1"><span className="font-medium">{a.actor?.full_name ?? 'Someone'}</span> {String(a.action).replace(/_/g, ' ')} <span className="text-mute">{a.title}</span></p>
                  <span className="shrink-0 text-xs text-mute">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
