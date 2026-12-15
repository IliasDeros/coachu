// Public surface of the Enrollment module. Other modules import only from here.
import type { FastifyInstance } from 'fastify'
import type { Db } from '../../platform/db'
import type { AuthIdentity } from '../../platform/auth/types'
import { createEnrollmentPort, createEnrollmentUseCases, type EnrollmentPort } from './application/useCases'
import { enrollmentRoutes } from './infra/http/routes'
import { PrismaEnrollmentRepository } from './infra/prismaEnrollmentRepository'

export type { EnrollmentPort }

export function createEnrollmentModule(db: Db) {
  const repo = new PrismaEnrollmentRepository(db)
  const useCases = createEnrollmentUseCases(repo)
  const port = createEnrollmentPort(repo)
  return {
    port,
    useCases,
    resolveActor: (identity: AuthIdentity) => useCases.resolveActor(identity),
    registerRoutes: (app: FastifyInstance) => enrollmentRoutes(app, useCases, port),
  }
}
