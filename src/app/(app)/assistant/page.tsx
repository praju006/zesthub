import { listConversations } from '@/actions/zestbot'
import { AssistantApp } from '@/components/assistant-app'

export default async function Assistant() {
  const r = await listConversations()
  return <AssistantApp initial={r.ok ? r.data : []} />
}
