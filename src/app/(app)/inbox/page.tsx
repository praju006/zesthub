import { memberCtx } from '@/lib/auth'
import { inbox } from '@/lib/inbox'
import { TeamInbox } from '@/components/team-inbox'

export default async function InboxPage({searchParams}:{searchParams:Promise<{message?:string}>}) {
  const {profile}=await memberCtx()
  const {message}=await searchParams
  const fields='id,sender,address,subject,received_at,archived,seen,starred,origin'
  const {data,error}=await inbox().select(fields).order('received_at',{ascending:false}).limit(300)
  if(error)return <p>Inbox temporarily unavailable. Please refresh in a moment.</p>
  if(message && /^[0-9a-f-]{36}$/.test(message) && !data.some(m=>m.id===message)){
    const {data:older}=await inbox().select(fields).eq('id',message).maybeSingle()
    if(older)data.unshift(older)
  }
  return <TeamInbox rows={data} role={profile.role} initial={message}/>
}
