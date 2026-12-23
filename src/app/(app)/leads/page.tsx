import { loadBoard } from '@/actions/leads'
import { LeadBoard } from '@/components/lead-board'

export default async function Leads() {
  const result = await loadBoard()
  return result.ok ? <LeadBoard {...result.data}/> : <p>Leads are available to approved members and admins. {result.error}</p>
}
