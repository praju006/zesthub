import { validCallback, clientId, scope } from '@/lib/chatgpt'
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const uri = body?.redirect_uris?.[0]
  if (typeof uri !== 'string' || !validCallback(uri) || body.redirect_uris.length !== 1)
    return Response.json({ error: 'invalid_redirect_uri' }, { status: 400 })
  return Response.json({ client_id: clientId(uri), redirect_uris: [uri], token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code'], response_types: ['code'], scope }, { status: 201 })
}
