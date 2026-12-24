import { convert } from 'html-to-text'
import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/token'
import { z } from 'zod'
import PostalMime from 'postal-mime'

export const inbox=()=>createAdminClient().from('zest_inbox')
export type MailRow={id:string;sender:string;address:string;subject:string;body:string;received_at:string;archived:boolean;seen:boolean;starred:boolean;origin:string}
export async function ingest(raw:ArrayBuffer,origin:string) {
  if(!raw.byteLength || raw.byteLength>4000000)throw new Error('Choose an email under 4 MB.')
  const mail=await PostalMime.parse(raw,{maxNestingDepth:20,maxPartCount:120,maxHeadersSize:131072,forceRfc822Attachments:true})
  const address=z.email().max(254).parse(mail.from?.address).toLowerCase()
  const subject=(mail.subject||'(No subject)').replace(/[\r\n\0]/g,' ').slice(0,300)
  const preview=mail.text?.trim() || (mail.html && convert(mail.html,{wordwrap:false,selectors:[{selector:'img',format:'skip'},{selector:'a',options:{ignoreHref:true}}]}))
  const body=(preview||'No text preview. Open the original for attachments.').replaceAll('\0','').trim().slice(0,30000)
  if(mail.otp || /one.time (code|pass(word|code))|reset (your )?password|security code|verification code|sign.in link|\bOTP\b/i.test(subject+' '+body.slice(0,200)))
    throw new Error('Authentication messages are excluded from the team inbox.')
  const fingerprint=hashToken(JSON.stringify([address,mail.messageId||[subject,body,mail.date]]))
  const result=await inbox().upsert({fingerprint,address,sender:(mail.from?.name||address).replaceAll('\0','').slice(0,120),
    subject,body,origin},{onConflict:'fingerprint',ignoreDuplicates:true}).select('id')
  if(result.error)throw new Error('Could not store this email. Check the inbox migration.')
  return result.data.length>0
}
