import { leadTools, handleLeadTool } from '@/lib/leads'
import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashToken } from '@/lib/token'
import { TOOLS, runTool } from '@/lib/zestbot/tools'

export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * ZestHub as a remote MCP server (Streamable HTTP, JSON responses).
 * Add it as a custom connector in Claude:  https://<your-site>/api/mcp
 * Auth: `Authorization: Bearer zh_...` (create one in Settings -> Claude).
 *
 * Every call runs as the token's owner through a normal Supabase session, so Row Level Security
 * and roles (guest = read-only) apply exactly as in the app. Tools = the same set ZestBot uses.
 */

const versions = ['2025-11-25', '2025-06-18', '2025-03-26']
const SERVER = { name: 'zesthub', version: '1.0.0' }
const WRITE_TOOLS = new Set(['create_idea', 'create_task'])

type Session = { leads: boolean; client: any; userId: string; role: string; exp: number }
const sessions = new Map<string, Session>()
const hits = new Map<string, { n: number; reset: number }>()

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
const rpcError = (id: unknown, code: number, message: string) => json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })
const unauthorized = () => json({ error: 'Invalid or missing token' }, 401, { 'WWW-Authenticate': 'Bearer realm="zesthub", resource_metadata="https://zest-hub-in.vercel.app/.well-known/oauth-protected-resource/mcp"' })

async function authenticate(req: Request): Promise<Session | null> {
  const m = /^Bearer\s+(zh_[A-Za-z0-9_-]{20,})$/.exec(req.headers.get('authorization') ?? '')
  if (!m) return null
  const hash = hashToken(m[1])
  const cached = sessions.get(hash)


  const admin = createAdminClient()
  const { data: tok, error: tokenError } = await admin.from('api_tokens').select('id, user_id, created_at').eq('token_hash', hash).is('revoked_at', null).maybeSingle()
  if (tokenError) throw tokenError
  if (!tok) return null
  const { data: profile } = await admin.from('profiles').select('id, email, role, approved').eq('id', tok.user_id).maybeSingle()
  if (!profile?.approved) return null
  let leads = false
  if (m[1].startsWith('zh_claude_') && ['admin','member'].includes(profile.role)) {
    const { data } = await admin.from('lead_connections').select('token_id').eq('token_id', tok.id).eq('owner_id', profile.id).maybeSingle()
    leads = !!data
  }
  if (m[1].startsWith('zh_gpt_') || m[1].startsWith('zh_claude_')) {
    if (Date.parse(tok.created_at) + 30 * 86400000 <= Date.now()) return null
    profile.role = 'guest'
  }

  // Recheck revocation, approval and role on every request, even for warm sessions.
  await admin.from('api_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', tok.id)
  if (cached && cached.userId === profile.id && cached.exp > Date.now()) {
    return { ...cached, leads, role: profile.role }
  }

  // Mint a real session for the user so RLS applies (no service-role queries on their behalf).
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: profile.email })
  const hashed = link.data?.properties?.hashed_token
  if (!hashed || link.data.user?.id !== profile.id) throw new Error('Account unavailable')
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: verified, error } = await anon.auth.verifyOtp({ token_hash: hashed, type: 'magiclink' })
  if (error || !verified.session || verified.user?.id !== profile.id) throw new Error('Session unavailable')

  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${verified.session.access_token}` } },
  })
  const session: Session = { leads, client, userId: profile.id, role: profile.role, exp: Date.now() + Math.min(2700, verified.session.expires_in - 30) * 1000 }
  sessions.set(hash, session)
  return session
}

function limited(userId: string) {
  const now = Date.now()
  const h = hits.get(userId)
  if (!h || h.reset < now) { hits.set(userId, { n: 1, reset: now + 60e3 }); return false }
  return ++h.n > 60
}

async function handle(msg: any, s: Session): Promise<Response | null> {
  const { id, method, params } = msg ?? {}
  if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') return rpcError(id, -32600, 'Invalid request')
  if (id === undefined) return null
  const tools = s.leads ? [...TOOLS, ...leadTools] : TOOLS
  switch (method) {
    case 'initialize':
      return json({ jsonrpc: '2.0', id, result: { protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: 'ZestHub is the Zest Sketchpad team workspace: projects, tasks, ideas, hackathons and chat.' } })
    case 'ping':
      return json({ jsonrpc: '2.0', id, result: {} })
    case 'tools/list':
      return json({
        jsonrpc: '2.0', id,
        result: {
          tools: tools.filter(t => s.role !== 'guest' || !WRITE_TOOLS.has(t.name)).map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.input_schema,
            annotations: { readOnlyHint: !WRITE_TOOLS.has(t.name) && !['save_lead','return_lead_draft','report_sent_match'].includes(t.name), destructiveHint: false, openWorldHint: false },
          })),
        },
      })
    case 'tools/call': {
      const name = String(params?.name ?? '')
      if (!tools.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`)
      if (WRITE_TOOLS.has(name) && s.role === 'guest') {
        return json({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: 'Guests have read-only access.' }] } })
      }
      const args = params?.arguments ?? {}
      if (typeof args !== 'object' || Array.isArray(args)) return rpcError(id, -32602, 'Expected an arguments object')
      const out = s.leads && leadTools.some(t=>t.name===name)
        ? await handleLeadTool(name,args,s.userId)
        : await runTool(name, args, { supabase: s.client, userId: s.userId }).catch(() => ({
        error: true, result: { error: 'Tool failed. Check arguments and permissions.' }, sources: [],
      }))
      const text = JSON.stringify({ result: out.result, sources: out.sources })
      return json({ jsonrpc: '2.0', id, result: { isError: !!out.error, content: [{ type: 'text', text: text.slice(0, 60_000) }] } })
    }
    default:
      if (typeof method === 'string' && method.startsWith('notifications/')) return null
      return rpcError(id, -32601, `Method not found: ${method}`)
  }
}

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')) {
    return json({ error: 'Untrusted origin' }, 403)
  }
  const version = req.headers.get('mcp-protocol-version')
  if (version && !versions.includes(version)) return json({ error: 'Unsupported MCP version' }, 400)
  let s: Session | null
  try {
    s = await authenticate(req)
  } catch {
    return json({ error: 'Workspace authentication unavailable' }, 503)
  }
  if (!s) return unauthorized()
  if (limited(s.userId)) return json({ error: 'Rate limit: 60 requests per minute' }, 429, { 'Retry-After': '30' })
  const body = await req.json().catch(() => null)
  if (!body) return rpcError(null, -32700, 'Parse error')
  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) return rpcError(null, -32600, 'Expected 1 to 20 requests')
    const out: unknown[] = []
    for (const m of body.slice(0, 20)) {
      const r = await handle(m, s)
      if (r) out.push(await r.json())
    }
    return out.length ? json(out) : new Response(null, { status: 202 })
  }
  const r = await handle(body, s)
  return r ?? new Response(null, { status: 202 })
}

export async function GET() {
  return new Response('ZestHub MCP endpoint. Use POST with a Bearer token.', { status: 405, headers: { Allow: 'POST' } })
}
