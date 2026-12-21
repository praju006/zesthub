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
  const [tokName, setTokName] = useState('Claude Duet')
  const [fresh, setFresh] = useState<string | null>(null)
  const endpoint = `${siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')}/api/mcp`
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
        <h2 className="font-semibold">Claude Duet &amp; MCP</h2>
        <p className="text-sm text-mute">Add ZestHub as a custom connector so Claude can search your workspace, list tasks and create ideas or tasks for you. It acts as you, with your permissions.</p>
        <div className="rounded-xl bg-canvas px-3 py-2 font-mono text-xs break-all">{endpoint}</div>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await createApiToken(tokName); if (r.ok) { setFresh(r.data); router.refresh() } else toast(r.error, 'error') }}>
          <input className={`${input} h-10`} value={tokName} onChange={(e) => setTokName(e.target.value)} placeholder="Token name" />
          <button className={`${btnPrimary} h-10 shrink-0`}>Create token</button>
        </form>
        {fresh && (
          <div className="rounded-xl border border-sky bg-sky-soft p-3 text-sm">
            <p className="mb-1 font-medium">Copy this token now. It won&apos;t be shown again.</p>
            <code className="block break-all text-xs">{fresh}</code>
            <button className="mt-2 text-xs font-medium text-sky-deep" onClick={() => navigator.clipboard.writeText(fresh).then(() => toast('Copied'))}>Copy</button>
          </div>
        )}
        {tokens.map((t) => (
          <div key={t.id} className="flex items-center justify-between text-sm"><span>{t.name} <span className="text-xs text-mute">…{t.last4} · {t.last_used_at ? `used ${fmtDate(t.last_used_at)}` : 'never used'}</span></span>
            <button className="text-xs text-[#8a1c1c]" onClick={async () => done(await revokeApiToken(t.id) as any, 'Token revoked')}>Revoke</button></div>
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
