import { issuer, scope } from '@/lib/chatgpt'
export function GET() {
  return Response.json({
    issuer, authorization_endpoint: issuer + '/connect-chatgpt',
    token_endpoint: issuer + '/api/oauth/token', registration_endpoint: issuer + '/api/oauth/register',
    scopes_supported: [scope], response_types_supported: ['code'], grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
  })
}
