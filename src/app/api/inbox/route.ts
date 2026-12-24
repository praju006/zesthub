import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/token'
import { ingest } from '@/lib/inbox'

// Write-only credentials cannot be used on the MCP server or to read inbox items.
export async function POST(req:Request) {
  const match=/^Bearer (zi_[a-zA-Z0-9_-]{43})$/.exec(req.headers.get('authorization')||'')
  if(!match)return new Response(null,{status:401})
  const db=createAdminClient()
  const {data:token}=await db.from('api_tokens').select('id,user_id').eq('token_hash',hashToken(match[1])).is('revoked_at',null).maybeSingle()
  if(!token)return new Response(null,{status:401})
  const {data:admin}=await db.from('profiles').select('id').eq('id',token.user_id).eq('approved',true).eq('role','admin').maybeSingle()
  if(!admin)return new Response(null,{status:403})
  if(req.headers.get('content-type')?.split(';')[0]!=='message/rfc822')return new Response(null,{status:415})
  if(Number(req.headers.get('content-length'))>4000000)return new Response(null,{status:413})
  try{
    const created=await ingest(await req.arrayBuffer(),'Mail sync')
    await db.from('api_tokens').update({last_used_at:new Date().toISOString()}).eq('id',token.id)
    return Response.json({created},{status:created?201:200})
  }catch(e){
    return new Response(null,{status:e instanceof Error && e.message.startsWith('Could not store')?503:422})
  }
}
