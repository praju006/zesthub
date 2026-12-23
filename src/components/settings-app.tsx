'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar, Badge, PageHeader } from './ui'
import { Field } from './modal'
import { useToast } from './toast'
import { btnGhost, btnPrimary, card, input } from './styles'
import { updateProfile } from '@/actions/profile'
import { createApiToken, revokeApiToken } from '@/actions/api-tokens'
import { fmtDate } from '@/lib/cn'
import { addAllowedDomain, approveMember, inviteMember, rejectMember, removeAllowedDomain, revokeInvite, setMemberRole } from '@/actions/team'

export function SettingsApp({ me, admin, pending, invites, domains, members, tokens, siteUrl }: { tokens: any[]; siteUrl: string; me: any; admin: boolean; pending: any[]; invites: any[]; domains: any[]; members: any[] }) {
  const router = useRouter()
  const toast = useToast()
  const [f, setF] = useState({ full_name: me.full_name ?? '', team_role: me.team_role ?? '', bio: me.bio ?? '', skills: (me.skills ?? []).join(', ') })
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('member')
  const [domain, setDomain] = useState('')
  const [tokName, setTokName] = useState('Claude')
  const [fresh, setFresh] = useState<string | null>(null)
  const endpoint = (siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '') + '/api/mcp'
  const [testing, setTesting] = useState(false)
  async function testConnector() {
    if (!fresh) return
    setTesting(true)
    try {
      const response = await fetch('/api/mcp', {
        method: 'POST', redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + fresh },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      })
      const tools = (await response.json()).result?.tools
      if (response.status === 401) toast('Token rejected. Check account approval or create a new token.', 'error')
      else if (response.ok && tools?.length) toast('Connected to ZestHub · ' + tools.length + ' tools available')
      else toast('Check the Supabase server key and API token migration on this deployment.', 'error')
    } catch {
      toast('Could not reach the connector.', 'error')
    } finally {
      setTesting(false)
    }
  }
  const done = async (r: { ok: boolean } & { error?: string }, msg: string) => { if (r.ok) { toast(msg); router.refresh() } else toast(r.error ?? 'Failed', 'error') }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title="Settings" />
      <form className={`${card} flex flex-col gap-4 p-5`} onSubmit={async (e) => {
        e.preventDefault()
        const r = await updateProfile({ full_name: f.full_name, team_role: f.team_role || null, bio: f.bio || null, skills: f.skills.split(',').map((s: string) => s.trim()).filter(Boolean) })
        done(r as any, 'Profile saved')
      }}>
        <div className="flex items-center gap-3"><Avatar name={me.full_name} src={me.avatar_url} size={48} /><div><p className="font-semibold">{me.email}</p><Badge tone="purple">{me.role}</Badge></div></div>
        <Field label="Name"><input className={input} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Role at Zest"><input className={input} value={f.team_role} onChange={(e) => setF({ ...f, team_role: e.target.value })} /></Field>
        <Field label="Skills (comma separated)"><input className={input} value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} /></Field>
        <Field label="Bio"><textarea className={`${input} h-24 py-3`} maxLength={300} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
        <button className={`${btnPrimary} self-end`}>Save profile</button>
      </form>


      <section className={`${card} flex flex-col gap-3 p-5`}>
        <h2 className="font-semibold">Claude &amp; MCP clients</h2>
        <p className="text-sm text-mute">For Claude or ChatGPT, use OAuth with <code className="break-all">https://zest-hub-in.vercel.app/mcp</code>. Access lasts 30 days. Claude lead permissions are separate and managed in <a className="underline" href="/leads">Client leads</a>.</p>
        <h3 className="text-sm font-semibold">Manual token setup</h3>
        <p className="text-sm text-mute">Claude can read workspace data including chat and tasks{me.role !== 'guest' && ' and create ideas and tasks'} with your permissions. Use a personal connector and keep your token private.</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Create and test a token below.</li>
          <li>In Claude, go to Customize → Connectors → Add → Custom → Web. Name it ZestHub and paste this URL.</li>
          <li>Choose No sign in and add a request header named <code>Authorization</code>. Paste the copied header value and connect.</li>
        </ol>
        <div className="rounded-xl bg-canvas px-3 py-2 font-mono text-xs break-all">{endpoint}</div>
        <button className={btnGhost + ' self-start'} onClick={() => navigator.clipboard.writeText(endpoint).then(() => toast('URL copied'))}>Copy URL</button>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Other MCP clients and HTTP requests</summary>
          <p className="my-2">Choose Streamable HTTP and use the URL above or /mcp. Set Authorization to Bearer followed by a space and your token. Send JSON via POST with Content-Type application/json and Accept application/json, text/event-stream.</p>
          <pre className="overflow-auto rounded-xl bg-canvas p-3 text-xs">{[
            { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'example', version: '1' } } },
            { method: 'notifications/initialized' },
            { id: 2, method: 'tools/list' },
            { id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: {} } },
          ].map(message => JSON.stringify({ jsonrpc: '2.0', ...message })).join('\n')}</pre>
          <p className="mt-2 text-mute">Send each line separately. Use a different token for each client so you can revoke access individually.</p>
        </details>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await createApiToken(tokName); if (r.ok) { setFresh(r.data); router.refresh() } else toast(r.error, 'error') }}>
          <input className={`${input} h-10`} value={tokName} onChange={(e) => setTokName(e.target.value)} placeholder="Token name" />
          <button className={`${btnPrimary} h-10 shrink-0`}>Create token</button>
        </form>
        {fresh && (
          <div className="rounded-xl border border-sky bg-sky-soft p-3 text-sm">
            <p className="mb-1 font-medium">Copy this token now. It won&apos;t be shown again.</p>
            <code className="block break-all text-xs">{fresh}</code>
            <button className="mt-2 text-xs font-medium text-sky-deep" onClick={() => navigator.clipboard.writeText(fresh).then(() => toast('Copied'))}>Copy token</button>
            <button className="ml-4 text-xs font-medium" onClick={() => navigator.clipboard.writeText('Bearer ' + fresh).then(() => toast('Header value copied'))}>Copy header value</button>
            <button className="ml-4 text-xs font-medium" disabled={testing} onClick={testConnector}>{testing ? 'Testing…' : 'Test connection'}</button>
            <button className="ml-4 text-xs" onClick={() => setFresh(null)}>Hide token</button>
          </div>
        )}
        {tokens.map((t) => (
          <div key={t.id} className="flex items-center justify-between text-sm"><span>{t.name === 'Claude (read only)' ? 'Claude OAuth · check Leads for extra access' : t.name} <span className="text-xs text-mute">…{t.last4} · {t.last_used_at ? `used ${fmtDate(t.last_used_at)}` : 'never used'}</span></span>
            <button className="text-xs text-[#8a1c1c]" onClick={async () => { setFresh(null); await done(await revokeApiToken(t.id), 'Token revoked') }}>Revoke</button></div>
        ))}
      </section>

      {admin && (
        <>
          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="font-semibold">Waiting for approval <span className="font-normal text-mute">{pending.length}</span></h2>
            {pending.length === 0 && <p className="text-sm text-mute">No pending sign-ups.</p>}
            {pending.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 text-sm"><Avatar name={p.full_name} src={p.avatar_url} size={32} /><span className="min-w-0 flex-1 truncate">{p.full_name ?? p.email}<span className="block text-xs text-mute">{p.email}</span></span>
                <button className={`${btnPrimary} h-9`} onClick={async () => done(await approveMember(p.id) as any, 'Approved')}>Approve</button>
                <button className={`${btnGhost} h-9`} onClick={async () => { if (confirm('Reject and delete this account?')) done(await rejectMember(p.id) as any, 'Rejected') }}>Reject</button></div>
            ))}
          </section>

          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="font-semibold">Members</h2>
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-3 text-sm"><Avatar name={m.full_name} src={m.avatar_url} size={28} /><span className="min-w-0 flex-1 truncate">{m.full_name ?? m.email}</span>
                <select disabled={m.id === me.id} value={m.role} className="h-9 rounded-lg border border-line px-2 text-xs" onChange={async (e) => done(await setMemberRole(m.id, e.target.value as any) as any, 'Role updated')}>
                  <option value="admin">Admin</option><option value="member">Member</option><option value="guest">Guest</option></select></div>
            ))}
          </section>

          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="font-semibold">Invites</h2>
            <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await inviteMember(email, inviteRole as any); if (r.ok) setEmail(''); done(r as any, 'Invite sent') }}>
              <input type="email" className={`${input} h-10 flex-1`} placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <select className="h-10 rounded-xl border border-line px-3 text-sm" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}><option value="member">Member</option><option value="guest">Guest</option><option value="admin">Admin</option></select>
              <button className={`${btnPrimary} h-10`}>Invite</button>
            </form>
            {invites.map((i) => <div key={i.id} className="flex items-center justify-between text-sm"><span>{i.email} <Badge>{i.role}</Badge></span><button className="text-xs text-[#8a1c1c]" onClick={async () => done(await revokeInvite(i.id) as any, 'Invite revoked')}>Revoke</button></div>)}
          </section>

          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="font-semibold">Auto-approve domains</h2>
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await addAllowedDomain(domain); if (r.ok) setDomain(''); done(r as any, 'Domain added') }}>
              <input className={`${input} h-10`} placeholder="zestsketchpad.in" value={domain} onChange={(e) => setDomain(e.target.value)} /><button className={`${btnPrimary} h-10`}>Add</button>
            </form>
            {domains.map((d) => <div key={d.domain ?? d} className="flex items-center justify-between text-sm"><span>{d.domain ?? d}</span><button className="text-xs text-[#8a1c1c]" onClick={async () => done(await removeAllowedDomain(d.domain ?? d) as any, 'Removed')}>Remove</button></div>)}
          </section>
        </>
      )}
    </div>
  )
}
