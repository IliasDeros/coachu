import { clerkPlugin, createClerkClient, getAuth } from '@clerk/fastify'
import type { FastifyInstance } from 'fastify'
import type { AuthVerifier } from './types'

export class ClerkAuthVerifier implements AuthVerifier {
  private client
  constructor(private keys: { publishableKey: string; secretKey: string }) {
    this.client = createClerkClient({ secretKey: keys.secretKey, publishableKey: keys.publishableKey })
  }

  async install(app: FastifyInstance) {
    // onRequest: so authentication runs before validation (401 wins over 400).
    await app.register(clerkPlugin, { publishableKey: this.keys.publishableKey, secretKey: this.keys.secretKey, hookName: 'onRequest' })
  }

  async authenticate(req: Parameters<AuthVerifier['authenticate']>[0]) {
    const { userId } = getAuth(req)
    if (!userId) return null
    return {
      provider: 'clerk' as const,
      externalId: userId,
      // Only called when the Clerk id is not linked yet. Only a verified primary email counts.
      getVerifiedEmail: async () => {
        const user = await this.client.users.getUser(userId)
        const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
        if (!primary || primary.verification?.status !== 'verified') {
          throw new Error('Primary email is not verified')
        }
        return primary.emailAddress.toLowerCase()
      },
    }
  }
}
