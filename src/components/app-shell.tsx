'use client'

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Inbox, BriefcaseBusiness, Bell, Box, Gamepad2, Home, Lightbulb, LogOut, Menu, MessageSquare, PenTool, Plus, Search, Settings, Sparkles, Trophy, Users, X, FolderKanban,
} from 'lucide-react'
import { AppCtx, type Me } from './app-context'
import { Avatar } from './ui'
import { Zee } from './zee'
import { ZestBotChat } from './zestbot-chat'
import { useToast } from './toast'
import { cn } from '@/lib/cn'
import { useWorkspacePresence } from '@/hooks/use-presence'
import { useNotificationCount } from '@/hooks/use-notifications'
import { touchPresence } from '@/actions/dashboard'
import { globalSearch } from '@/actions/search'

const NAV = [
  { href: '/', label: 'Dashboard', icon: Home },
  { href: '/chat', label: 'Chat', icon: MessageSquare, badge: 'chat' },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/inbox', label: 'Inbox', icon: Inbox },
  { href: '/leads', label: 'Leads', icon: BriefcaseBusiness },
  { href: '/ideas', label: 'Ideas', icon: Lightbulb },
  { href: '/hackathons', label: 'Hackathons', icon: Trophy },
  { href: '/3d', label: '3D Studio', icon: Box },
  { href: '/game', label: 'Game Dev', icon: Gamepad2 },
  { href: '/whiteboard', label: 'Whiteboard', icon: PenTool },
  { href: '/assistant', label: 'ZestBot', icon: Sparkles },
] as const

const TABS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/chat', label: 'Chat', icon: MessageSquare },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/assistant', label: 'ZestBot', icon: Sparkles },
  { href: '/team', label: 'Team', icon: Users },
] as const

const active = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'))

export function AppShell({ me, unreadNotifications, unreadChat, children }: { me: Me; unreadNotifications: number; unreadChat: number; children: ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const toast = useToast()
  const [drawer, setDrawer] = useState(false)
  const [palette, setPalette] = useState(false)
  const [bot, setBot] = useState(false)
  const [menu, setMenu] = useState(false)

  const meP = useMemo(() => ({ id: me.id, name: me.name, avatar: me.avatar }), [me.id, me.name, me.avatar])
  const { onlineIds } = useWorkspacePresence(meP)
  const { count } = useNotificationCount(me.id, unreadNotifications, (n) => toast(n.title))

  useEffect(() => {
    touchPresence()
    const t = setInterval(touchPresence, 2 * 60e3)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    setDrawer(false)
    setMenu(false)
  }, [path])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const ctx = useMemo(() => ({ me, onlineIds }), [me, onlineIds])
  const onChat = path.startsWith('/chat')

  const sidebar = (
    <nav className="flex h-full flex-col overflow-y-auto gap-1 p-4" aria-label="Main">
      <Link href="/" className="mb-4 flex items-center gap-2.5 px-2 py-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/zest-logo.jpg" alt="" className="h-9 w-9 rounded-xl" />
        <span className="text-lg font-semibold tracking-tight">ZestHub</span>
      </Link>
      {NAV.map((n) => {
        const on = active(path, n.href)
        const badge = 'badge' in n ? unreadChat : 0
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? 'page' : undefined}
            className={cn('flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition', on ? 'bg-sky-soft text-sky-deep' : 'text-[#3c4043] hover:bg-canvas')}
          >
            <n.icon size={18} />
            <span className="flex-1">{n.label}</span>
            {badge > 0 && <span className="rounded-full bg-ink px-1.5 text-[11px] font-semibold text-white">{badge > 99 ? '99+' : badge}</span>}
          </Link>
        )
      })}
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        {[{ href: '/team', label: 'Team', icon: Users }, { href: '/settings', label: 'Settings', icon: Settings }].map((n) => (
          <Link key={n.href} href={n.href} className={cn('flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium', active(path, n.href) ? 'bg-sky-soft text-sky-deep' : 'text-[#3c4043] hover:bg-canvas')}>
            <n.icon size={18} /> {n.label}
          </Link>
        ))}
        <div className="mt-2 flex items-center gap-2.5 rounded-xl px-2 py-1.5">
          <Avatar name={me.name} src={me.avatar} size={32} online />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{me.name}</p>
            <p className="truncate text-xs capitalize text-mute">{me.role}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button aria-label="Sign out" title="Sign out" className="flex h-8 w-8 items-center justify-center rounded-lg text-mute hover:bg-canvas">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </div>
    </nav>
  )

  return (
    <AppCtx.Provider value={ctx}>
      <div className="flex min-h-dvh bg-canvas">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-line bg-white lg:block">{sidebar}</aside>

        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden" onMouseDown={() => setDrawer(false)}>
            <div className="absolute inset-0 bg-ink/40" />
            <aside className="zh-fade absolute inset-y-0 left-0 w-72 bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur md:px-6">
            <button onClick={() => setDrawer(true)} aria-label="Open menu" className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-canvas lg:hidden">
              <Menu size={20} />
            </button>
            <button
              onClick={() => setPalette(true)}
              className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-canvas px-3.5 text-left text-sm text-mute hover:border-[#d9dce0] md:max-w-md"
            >
              <Search size={16} />
              <span className="flex-1 truncate">Search ZestHub</span>
              <kbd className="hidden rounded-md border border-line bg-white px-1.5 text-[11px] md:block">⌘K</kbd>
            </button>
            <div className="flex-1" />
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex h-10 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-sm font-medium text-white">
                <Plus size={16} /> <span className="hidden sm:inline">New</span>
              </button>
              {menu && (
                <div className="zh-fade absolute right-0 top-12 w-48 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-lg">
                  {[['New project', '/projects?new=1'], ['New idea', '/ideas?new=1'], ['New channel', '/chat?new=1']].map(([l, h]) => (
                    <Link key={h} href={h} className="block rounded-xl px-3 py-2 text-sm hover:bg-canvas">{l}</Link>
                  ))}
                </div>
              )}
            </div>
            <Link href="/notifications" aria-label={`Notifications${count ? `, ${count} unread` : ''}`} className="relative flex h-10 w-10 items-center justify-center rounded-xl hover:bg-canvas">
              <Bell size={19} />
              {count > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-ink" />}
            </Link>
          </header>

          <main className={cn('flex-1', onChat ? 'min-h-0' : 'px-4 py-6 pb-28 md:px-8 md:py-8 lg:pb-10')}>{children}</main>
        </div>

        {/* Mobile bottom tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Tabs">
          {TABS.map((t) => {
            const on = active(path, t.href)
            return (
              <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={cn('flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium', on ? 'text-ink' : 'text-mute')}>
                <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', on && 'bg-sky')}>
                  <t.icon size={18} />
                </span>
                {t.label}
              </Link>
            )
          })}
        </nav>

        {/* Floating "Ask ZestBot" */}
        {!path.startsWith('/assistant') && !bot && (
          <button
            onClick={() => setBot(true)}
            className="fixed bottom-20 right-4 z-30 flex h-12 items-center gap-2 rounded-full bg-ink pl-2 pr-4 text-sm font-medium text-white shadow-lg transition hover:scale-[1.03] lg:bottom-6 lg:right-6"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white">
              <Zee size={26} head />
            </span>
            Ask ZestBot
          </button>
        )}
        {bot && (
          <div className="fixed inset-0 z-50" onMouseDown={() => setBot(false)}>
            <div className="absolute inset-0 bg-ink/30" />
            <aside
              onMouseDown={(e) => e.stopPropagation()}
              className="zh-fade absolute inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-[24px] bg-white shadow-xl md:inset-y-0 md:left-auto md:right-0 md:w-[440px] md:rounded-none"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Zee size={32} head />
                  <span className="font-semibold">ZestBot</span>
                </div>
                <div className="flex items-center gap-1">
                  <Link href="/assistant" className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-sky-deep hover:bg-sky-soft">Open full</Link>
                  <button onClick={() => setBot(false)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg text-mute hover:bg-canvas">
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1">
                <ZestBotChat conversationId={null} compact />
              </div>
            </aside>
          </div>
        )}

        {palette && <Palette onClose={() => setPalette(false)} go={(h) => { setPalette(false); router.push(h) }} />}
      </div>
    </AppCtx.Provider>
  )
}

type Hit = { entity_type: string; entity_id: string; title: string; href: string; snippet: string }

function Palette({ onClose, go }: { onClose: () => void; go: (href: string) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [sel, setSel] = useState(0)
  const [loading, start] = useTransition()
  const seq = useRef(0)

  const quick = NAV.map((n) => ({ entity_type: 'page', entity_id: n.href, title: n.label, href: n.href, snippet: '' }))
  const list: Hit[] = q.trim().length < 2 ? quick : hits

  useEffect(() => {
    if (q.trim().length < 2) return
    const id = ++seq.current
    const t = setTimeout(() => {
      start(async () => {
        const r = await globalSearch(q)
        if (id === seq.current) {
          setHits(r.ok ? r.data : [])
          setSel(0)
        }
      })
    }, 200)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center bg-ink/40 p-4 pt-[12vh]" onMouseDown={onClose}>
      <div role="dialog" aria-label="Search" onMouseDown={(e) => e.stopPropagation()} className="zh-fade w-full max-w-xl overflow-hidden rounded-[20px] bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-mute" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, list.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              if (e.key === 'Enter' && list[sel]) go(list[sel].href)
            }}
            placeholder="Search projects, ideas, tasks, chats…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none"
          />
          {loading && <span className="text-xs text-mute">Searching…</span>}
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {list.length === 0 && <li className="px-3 py-8 text-center text-sm text-mute">No results for &ldquo;{q}&rdquo;</li>}
          {list.map((h, i) => (
            <li key={h.entity_type + h.entity_id}>
              <button onMouseEnter={() => setSel(i)} onClick={() => go(h.href)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === sel && 'bg-sky-soft')}>
                <span className="w-16 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-mute">{h.entity_type}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{h.title}</span>
                  {h.snippet && <span className="block truncate text-xs text-mute">{h.snippet}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
