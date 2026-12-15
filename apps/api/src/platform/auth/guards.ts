import type { FastifyRequest } from 'fastify'
import { DomainError } from '../errors'
import type { Actor, ActorRole } from './types'

export function requireRole(...roles: ActorRole[]) {
  return async (req: FastifyRequest) => {
    if (!req.actor) throw new DomainError('UNAUTHENTICATED', 'Sign in first.')
    if (!roles.includes(req.actor.role)) throw new DomainError('FORBIDDEN', 'Your role cannot do this.')
  }
}

export function actorOf(req: FastifyRequest): Actor {
  if (!req.actor) throw new DomainError('UNAUTHENTICATED', 'Sign in first.')
  return req.actor
}
