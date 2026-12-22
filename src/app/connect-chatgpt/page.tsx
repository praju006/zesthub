import { redirect } from 'next/navigation'
import { randomBytes } from 'node:crypto'
import { memberCtx } from '@/lib/auth'
import { provider, grant, validCallback, issuer, clientId, scope, resource } from '@/lib/chatgpt'

export default async function Consent({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams
  const { redirect_uri: uri, code_challenge: challenge, state } = q
  if (Object.values(q).some(v => typeof v !== 'string') || !validCallback(uri) || q.client_id !== clientId(uri)
    || q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !/^[a-zA-Z0-9_-]{43}$/.test(challenge)
    || !state || (q.resource && q.resource !== resource) || (q.scope && q.scope !== scope))
    return <p>Invalid authorization request. Restart the connection in your MCP client.</p>
  const { user } = await memberCtx()
  const app = provider(uri)
  const owner = user.id
  async function approve() {
    'use server'
    const ctx = await memberCtx()
    if (ctx.user.id !== owner) throw new Error('Account changed')
    const code = randomBytes(32).toString('base64url')
    const { error } = await ctx.supabase.from('api_tokens').insert({
      user_id: owner, name: 'Pending ' + app + ' approval', token_hash: grant(code, uri, challenge), last4: '----',
    })
    if (error) throw new Error('Could not authorize connector')
    redirect(uri + '?' + new URLSearchParams({ code, state, iss: issuer }))
  }
  return <main className="mx-auto mt-24 max-w-lg space-y-5 rounded-xl border border-line p-8">
    <h1 className="text-2xl font-semibold">Connect ZestHub to {app}?</h1>
    <p>Signed in as {user.email}</p>
    <p>For 30 days, {app} can read projects, ideas, tasks, hackathons, team workload and chat messages you can access. It cannot create or change records.</p>
    <p>Revoke access anytime in ZestHub Settings.</p>
    <form action={approve} className="flex gap-5 items-center">
      <button className="rounded-xl bg-blue-600 px-4 py-3 text-white">Allow read access</button>
      <a href={uri + '?' + new URLSearchParams({ error: 'access_denied', state, iss: issuer })}>Cancel</a>
    </form>
  </main>
}
