'use client'
import { useState, useEffect, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Archive, Inbox, Star, Upload, RefreshCw, Search, ArrowLeft, Mail, ArrowUpRight } from 'lucide-react'
import { issueInboxKey, importEmail, markMail, openMail, mailToLead } from '@/actions/inbox'
import type { MailRow } from '@/lib/inbox'
import { useToast } from './toast'
import { btnPrimary, btnGhost, card } from './styles'

type Row=Omit<MailRow,'body'>
export function TeamInbox({rows,role,initial}:{rows:Row[];role:string;initial?:string}){
  const router=useRouter()
  const toast=useToast()
  const [pending,start]=useTransition()
  const [query,search]=useState('')
  const [folder,choose]=useState('Inbox')
  const [selected,select]=useState(initial||'')
  const [body,display]=useState('')
  const [credential,reveal]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const item=rows.find(m=>m.id===selected)
  const writer=role!=='guest'
  const filtered=rows.filter(m=>(folder==='Archived'?m.archived:folder==='Starred'?m.starred:!m.archived && (folder!=='Unread'||!m.seen)) &&
    [m.subject,m.sender,m.address].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(()=>{
    const timer=setInterval(()=>{if(document.visibilityState==='visible')router.refresh()},60000)
    return ()=>clearInterval(timer)
  },[router])
  useEffect(()=>{
    let live=true
    display('')
    if(selected)openMail(selected).then(r=>{if(live)display(r.ok?r.data:'Could not open this email.')})
    return ()=>{live=false}
  },[selected])
  function mark(row:Row,key:'archived'|'seen'|'starred'){
    start(async()=>{
      const result=await markMail(row.id,key,!row[key])
      if(!result.ok)return toast(result.error,'error')
      if(key==='archived')select('')
      router.refresh()
    })
  }
  return <main className="crm mx-auto max-w-6xl space-y-5 pb-10">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-5"><h1 className="text-3xl font-semibold tracking-tight">Inbox</h1>
        {writer&&<Link className="text-sm text-mute hover:text-ink" href="/leads">Leads ↗</Link>}</div>
        <p className="mt-1 text-xs text-mute">Shared with all approved teammates · {rows.filter(m=>!m.seen&&!m.archived).length} unread</p></div>
      <div className="flex gap-2">
        <button className={btnGhost} aria-label="Refresh inbox" onClick={()=>router.refresh()}><RefreshCw size={16}/></button>
        {role==='admin'&&<>
          <input hidden type="file" ref={file} accept=".eml" onChange={e=>{
            const f=e.target.files?.[0];e.target.value=''
            if(!f||!confirm('Share the text of this email with all approved teammates?'))return
            if(f.size>850000)return toast('Choose a .eml under 850 KB','error')
            const form=new FormData();form.set('email',f)
            start(async()=>{const r=await importEmail(form);if(!r.ok)return toast(r.error,'error');toast(r.data?'Email imported':'Already in Inbox');router.refresh()})
          }}/>
          <button disabled={pending} onClick={()=>file.current?.click()} className={btnPrimary}><Upload size={15}/>Import .eml</button>
        </>}
      </div>
    </header>
    {role==='admin'&&<details className={card+' p-4 text-sm'}>
      <summary className="cursor-pointer font-medium">Incoming mail setup</summary>
      <p className="my-3 text-mute">Connect a trusted mail forwarder using a write-only key. Send only business messages intended for the entire team. Revoke keys in Settings. Creating a key alone does not activate forwarding.</p>
      <code className="block break-all rounded-xl bg-canvas p-3 text-xs">POST https://zest-hub-in.vercel.app/api/inbox · Authorization: Bearer &lt;key&gt; · Content-Type: message/rfc822 · Raw message up to 4 MB</code>
      {credential?<div className="mt-3 flex flex-wrap gap-2">
        <button className={btnPrimary} onClick={async()=>{await navigator.clipboard.writeText(credential);toast('Copied. Keep this key private.')}}>Copy key once</button>
        <button className={btnGhost} onClick={()=>reveal('')}>Hide key</button></div>:
        <button className={btnGhost+' mt-3'} disabled={pending} onClick={()=>start(async()=>{const r=await issueInboxKey();if(r.ok)reveal(r.data);else toast(r.error,'error')})}>Generate inbox key</button>}
    </details>}
    <div className="flex gap-1 overflow-auto">{['Inbox','Unread','Starred','Archived'].map(name=>
      <button key={name} aria-pressed={folder===name} className={'rounded-xl px-4 py-2 text-sm font-medium '+(folder===name?'bg-[#162c40] text-white':'text-mute hover:bg-white')}
        onClick={()=>{choose(name);select('')}}>{name}</button>)}</div>
    <section className={card+' grid min-h-[55vh] overflow-hidden lg:grid-cols-[360px_1fr]'}>
      <div className={(item?'hidden lg:block ':'')+'min-w-0 border-r border-line'}>
        <label className="flex items-center gap-2 border-b border-line p-4 text-mute"><Search size={17}/><input value={query} onChange={e=>search(e.target.value)} className="w-full text-sm" placeholder="Search sender or subject" aria-label="Search inbox"/></label>
        <div className="max-h-[64vh] overflow-auto">
        {filtered.map(m=><button key={m.id} onClick={()=>{select(m.id);if(writer&&!m.seen)mark(m,'seen')}} className={'block w-full border-b border-line p-4 text-left text-sm hover:bg-canvas '+(selected===m.id?'bg-sky-soft':'')}>
          <span className="flex items-center gap-2">{!m.seen&&<span className="h-2 w-2 shrink-0 rounded-full bg-blue-600"/>}
          <span className="flex-1 truncate font-semibold">{m.sender}</span>{m.starred&&<Star size={14} fill="#f5c351"/>}
          <time className="text-xs text-mute">{new Date(m.received_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})}</time></span>
          <span className="mt-1 block truncate">{m.subject}</span></button>)}
        {!filtered.length&&<p className="p-6 text-sm text-mute">{rows.length?'No matching messages.':'No team mail yet. Admins can import a business email as a .eml file.'}</p>}
        </div>
      </div>
      {!item?<div className="hidden place-content-center justify-items-center gap-3 p-8 text-sm text-mute lg:grid"><Inbox size={28}/><p>Select a message to read it here.</p></div>:
      <article key={item.id} className="zh-fade min-w-0 space-y-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <button className={btnGhost} onClick={()=>select('')} aria-label="Back to list"><ArrowLeft size={15}/></button>
          {writer&&<>
            <button disabled={pending} className={btnGhost} onClick={()=>mark(item,'starred')} aria-label="Toggle star"><Star size={15} fill={item.starred?'#f5c351':'none'}/></button>
            <button disabled={pending} className={btnGhost} onClick={()=>mark(item,'archived')}><Archive size={15}/>{item.archived?'Restore':'Archive'}</button>
            <button disabled={pending} className={btnGhost} onClick={()=>mark(item,'seen')}><Mail size={15}/>{item.seen?'Mark unread':'Mark read'}</button>
            <button disabled={pending} className={btnPrimary} onClick={()=>{
              if(!confirm('Copy the sender and subject into shared Leads? Enabled Claude lead connections can read them.'))return
              start(async()=>{const r=await mailToLead(item.id);if(!r.ok)return toast(r.error,'error');router.push('/leads?lead='+r.data)})
            }}>Create lead<ArrowUpRight size={15}/></button>
          </>}
        </div>
        <h2 className="break-words text-xl font-semibold">{item.subject}</h2>
        <div className="break-words border-b border-line pb-4 text-sm">{item.sender} · {item.address}<p className="mt-1 text-xs text-mute">{item.origin} · {new Date(item.received_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p></div>
        <div className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-words text-sm leading-7">{body||'Loading…'}</div>
      </article>}
    </section>
    <p className="text-xs text-mute">Latest 300 messages · Read, star and archive apply to the team. Original mail and attachments stay in the mailbox.</p>
  </main>
}
