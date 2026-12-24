'use server'
import { randomBytes } from 'node:crypto'
import { hashToken } from '@/lib/token'
import { adminCtx,memberCtx,writerCtx } from '@/lib/auth'
import { inbox,ingest } from '@/lib/inbox'
import { guarded,unwrap,unwrapOk } from '@/lib/action'
import { addLead } from '@/lib/leads'
import { z } from 'zod'

export async function importEmail(form:FormData){
  return guarded(async()=>{
    await adminCtx()
    const file=form.get('email')
    if(!(file instanceof File)||!file.name.toLowerCase().endsWith('.eml')||file.size>850000) throw new Error('Choose a .eml file under 850 KB.')
    return ingest(await file.arrayBuffer(),'Imported')
  })
}
export async function markMail(id:string,field:string,value:boolean){
  return guarded(async()=>{
    await writerCtx()
    const key=z.enum(['seen','archived','starred']).parse(field)
    unwrapOk(await inbox().update({[key]:z.boolean().parse(value)}).eq('id',z.uuid().parse(id)))
  })
}
export async function openMail(id:string){
  return guarded(async()=>{
    await memberCtx()
    const mail=unwrap(await inbox().select('body').eq('id',z.uuid().parse(id)).single())
    return String(mail.body)
  })
}
export async function mailToLead(id:string){
  return guarded(async()=>{
    const {profile,user}=await writerCtx()
    const mail=unwrap(await inbox().select().eq('id',z.uuid().parse(id)).single())
    const row=await addLead({title:mail.subject.slice(0,150),email:mail.address,contact:mail.sender,
      source:'https://zest-hub-in.vercel.app/inbox?message='+mail.id,notes:'From the team inbox. Review the original message before replying.'},user.id,profile.full_name||'Member')
    return row.id
  })
}

export async function issueInboxKey(){
  return guarded(async()=>{
    const {user,supabase}=await adminCtx()
    const token='zi_'+randomBytes(32).toString('base64url')
    unwrapOk(await supabase.from('api_tokens').insert({user_id:user.id,name:'Inbox · incoming mail only',token_hash:hashToken(token),last4:token.slice(-4)}))
    return token
  })
}
