import type { FastifyInstance, FastifyRequest } from 'fastify'

export type ActorRole = 'coach' | 'student' | 'enrollment_admin'
export interface Actor {
  userId: string
  role: ActorRole
}

export interface AuthIdentity {
  provider: 'clerk' | 'dev'
  externalId?: string // Clerk user id
  getVerifiedEmail(): Promise<string> // lowercase
}

export interface AuthVerifier {
  /** Optional one-time setup (e.g. registering the Clerk plugin). */
  install?(app: FastifyInstance): Promise<void>
  authenticate(req: FastifyRequest): Promise<AuthIdentity | null>
}

declare module 'fastify' {
  interface FastifyRequest {
    actor: Actor | null
  }
}
