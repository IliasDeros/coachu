// Public surface of the Scheduling module.
import type { FastifyInstance } from 'fastify'
import type { Clock } from '../../platform/clock'
import type { Db } from '../../platform/db'
import type { EventBus } from '../../platform/events'
import type { EnrollmentPort } from '../enrollment'
import { createSchedulingUseCases } from './application/useCases'
import { schedulingRoutes } from './infra/http/routes'
import { PrismaSchedulingRepository } from './infra/prismaSchedulingRepository'

export type { SchedulingUseCases } from './application/useCases'

export function createSchedulingModule(deps: { db: Db; clock: Clock; bus: EventBus; enrollment: EnrollmentPort }) {
  const repo = new PrismaSchedulingRepository(deps.db)
  const useCases = createSchedulingUseCases({ repo, enrollment: deps.enrollment, clock: deps.clock, bus: deps.bus })
  return { useCases, registerRoutes: (app: FastifyInstance) => schedulingRoutes(app, useCases) }
}
