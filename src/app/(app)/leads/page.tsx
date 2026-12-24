import { loadBoard } from '@/actions/leads'
import { LeadBoard } from '@/components/lead-board'

export default async function Leads({searchParams}:{searchParams:Promise<{lead?:string}>}) {
  const {lead}=await searchParams
  const result = await loadBoard()
  return result.ok ? <LeadBoard initial={lead} {...result.data}/> : <p>Leads are available to approved members and admins. {result.error}</p>
}
