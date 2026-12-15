import type { AuthVerifier } from './types'

/** `Authorization: Bearer dev:<email>`. For tests and keyless runs only. */
export class DevAuthVerifier implements AuthVerifier {
  async authenticate(req: Parameters<AuthVerifier['authenticate']>[0]) {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer dev:')) return null
    const email = header.slice('Bearer dev:'.length).trim().toLowerCase()
    if (!email) return null
    return { provider: 'dev' as const, getVerifiedEmail: async () => email }
  }
}
