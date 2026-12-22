import { randomBytes, createHash } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/token'
import { provider, grant, scope, resource, validCallback, clientId } from '@/lib/chatgpt'

export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text())
  const uri = form.get('redirect_uri') ?? ''
  const verifier = form.get('code_verifier') ?? ''
  const code = form.get('code') ?? ''
  const invalid = () => Response.json({ error: 'invalid_grant' }, { status: 400 })
  if (!validCallback(uri) || form.get('client_id') !== clientId(uri) || form.get('grant_type') !== 'authorization_code'
    || (form.has('resource') && form.get('resource') !== resource) || !code || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return invalid()
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const token = (provider(uri) === 'Claude' ? 'zh_claude_' : 'zh_gpt_') + randomBytes(32).toString('base64url')
  // Replace the single-use grant atomically. Concurrent exchanges cannot reuse the code.
  const { data } = await createAdminClient().from('api_tokens')
    .update({ name: provider(uri) + ' (read only)', token_hash: hashToken(token), last4: token.slice(-4) })
    .eq('token_hash', grant(code, uri, challenge)).is('revoked_at', null)
    .gt('created_at', new Date(Date.now() - 300000).toISOString()).select('id').maybeSingle()
  if (!data) return invalid()
  return Response.json({ access_token: token, token_type: 'Bearer', expires_in: 2591700, scope },
    { headers: { 'Cache-Control': 'no-store' } })
}
