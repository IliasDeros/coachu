import type { FastifyInstance } from 'fastify'
import { DomainError } from '../errors'
import type { AuthIdentity, AuthVerifier } from './types'

export interface ActorResolver {
  resolve(identity: AuthIdentity): Promise<{ userId: string; role: 'coach' | 'student' | 'enrollment_admin' }>
}

/** Adds an onRequest hook (before validation, so 401 wins over 400) to the (encapsulated) scope it is registered in: authenticate, then resolve the actor. */
export function addAuthHook(app: FastifyInstance, verifier: AuthVerifier, resolver: ActorResolver, opts: { skipPaths?: string[] } = {}) {
  app.addHook('onRequest', async (req) => {
    if (opts.skipPaths?.some((p) => req.url.split('?')[0] === p)) return
    const identity = await verifier.authenticate(req)
    if (!identity) throw new DomainError('UNAUTHENTICATED', 'Sign in first.')
    req.actor = await resolver.resolve(identity)
  })
}
