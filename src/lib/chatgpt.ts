import 'server-only'
import { hashToken } from './token'

export const issuer = 'https://zest-hub-in.vercel.app'
export const resource = issuer + '/mcp'
export const scope = 'workspace.read'
const claudeCallback = 'https://claude.ai/api/mcp/auth_callback'
export const provider = (uri: string) => uri === claudeCallback ? 'Claude' : 'ChatGPT'
export const validCallback = (uri: string) =>
  uri === claudeCallback || /^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]+)$/.test(uri)
export const clientId = (uri: string) => provider(uri).toLowerCase() + '-' + hashToken(uri)
export const grant = (code: string, uri: string, challenge: string) =>
  hashToken(JSON.stringify(['chatgpt', code, uri, challenge]))
