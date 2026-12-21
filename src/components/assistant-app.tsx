'use client'

import { useState } from 'react'
import { MessageSquarePlus, Trash2 } from 'lucide-react'
import { ZestBotChat } from './zestbot-chat'
import { cn, timeAgo } from '@/lib/cn'
import { deleteConversation, listConversations } from '@/actions/zestbot'

type Conv = { id: string; title: string; updated_at: string }

export function AssistantApp({ initial }: { initial: Conv[] }) {
  const [convs, setConvs] = useState(initial)
  const [sel, setSel] = useState<string | null>(null)
  const [key, setKey] = useState(0)

  const refresh = async () => {
    const r = await listConversations()
    if (r.ok) setConvs(r.data)
  }

  return (
    <div className="-mx-4 -my-6 -mb-28 flex h-[calc(100dvh-4rem-4rem)] md:-mx-8 md:-my-8 lg:-mb-10 lg:h-[calc(100dvh-4rem)]">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-line bg-white md:flex">
        <div className="p-3">
          <button
            onClick={() => { setSel(null); setKey((k) => k + 1) }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-medium text-white"
          >
            <MessageSquarePlus size={16} /> New chat
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto px-2 pb-3">
          {convs.length === 0 && <li className="px-3 py-6 text-center text-sm text-mute">No conversations yet</li>}
          {convs.map((c) => (
            <li key={c.id} className="group relative">
              <button
                onClick={() => setSel(c.id)}
                className={cn('flex w-full flex-col rounded-xl px-3 py-2.5 text-left hover:bg-canvas', sel === c.id && 'bg-sky-soft')}
              >
                <span className="truncate pr-6 text-sm font-medium">{c.title}</span>
                <span className="text-xs text-mute">{timeAgo(c.updated_at)}</span>
              </button>
              <button
                aria-label="Delete conversation"
                onClick={async () => {
                  await deleteConversation(c.id)
                  if (sel === c.id) { setSel(null); setKey((k) => k + 1) }
                  refresh()
                }}
                className="absolute right-2 top-3 hidden h-7 w-7 items-center justify-center rounded-lg text-mute hover:bg-white group-hover:flex"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0 flex-1 bg-white">
        <ZestBotChat key={key} conversationId={sel} onConversation={(id) => { setSel(id); refresh() }} />
      </div>
    </div>
  )
}
