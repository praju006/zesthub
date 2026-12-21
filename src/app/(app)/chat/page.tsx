import { listChannels } from '@/actions/chat'
import { listMembers } from '@/actions/profile'
import { ChatApp } from '@/components/chat-app'
import { EmptyState } from '@/components/ui'

export default async function Chat({ searchParams }: { searchParams: Promise<{ channel?: string; new?: string }> }) {
  const sp = await searchParams
  const [c, m] = await Promise.all([listChannels(), listMembers()])
  if (!c.ok) return <EmptyState title="Couldn't load chat" hint={c.error} />
  return <ChatApp channels={c.data} members={m.ok ? (m.data as any[]) : []} initialChannel={sp.channel ?? null} openNew={sp.new === '1'} />
}
