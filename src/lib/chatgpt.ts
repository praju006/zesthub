import 'server-only'
import { hashToken } from './token'

export const issuer = 'https://zest-hub-in.vercel.app'
export const resource = issuer + '/mcp'
export const scope = 'workspace.read'
export const validCallback = (uri: string) =>
  /^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]+)$/.test(uri)
export const clientId = (uri: string) => 'chatgpt-' + hashToken(uri)
export const grant = (code: string, uri: string, challenge: string) =>
  hashToken(JSON.stringify(['chatgpt', code, uri, challenge]))
