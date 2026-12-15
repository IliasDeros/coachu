import Fastify, { type FastifyInstance } from 'fastify'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod'
import { z } from 'zod'
import type { Config } from './platform/config'
import type { Clock } from './platform/clock'
import { createPrisma, type Db } from './platform/db'
import { errorHandler } from './platform/errors'
import type { EventBus } from './platform/events'
import type { AuthVerifier } from './platform/auth/types'
import { addAuthHook } from './platform/auth/plugin'
import { createEnrollmentModule } from './modules/enrollment'
import { createSchedulingModule } from './modules/scheduling'
import { createNotificationsModule } from './modules/notifications'

export interface AppDeps {
  prisma: Db
  clock: Clock
  bus: EventBus
  authVerifier: AuthVerifier
  config: Pick<Config, 'AUTH_MODE' | 'LOG_LEVEL'>
  logger?: boolean
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { prisma, clock, bus, authVerifier, config } = deps
  const app = Fastify({
    logger: deps.logger === false ? false : { level: config.LOG_LEVEL, redact: ['req.headers.authorization'] },
  })
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  app.setErrorHandler(errorHandler)
  app.decorateRequest('actor', null)

  await app.register(swagger, {
    openapi: { info: { title: 'coachU API', version: '0.1.0', description: 'Coaching session booking' } },
    transform: jsonSchemaTransform,
  })
  await app.register(swaggerUi, { routePrefix: '/docs' })
  await authVerifier.install?.(app)

  app.get('/health', { schema: { hide: true } }, async () => ({ status: 'ok' }))

  const enrollment = createEnrollmentModule(prisma)
  const scheduling = createSchedulingModule({ db: prisma, clock, bus, enrollment: enrollment.port })
  const notifications = createNotificationsModule({ db: prisma, bus, clock })

  await app.register(
    async (api) => {
      if (config.AUTH_MODE === 'dev') {
        // Public: lists seeded users for the dev-mode picker.
        api.get('/dev/users', { schema: { tags: ['Dev'], summary: 'Seeded users (dev mode only)', operationId: 'listDevUsers', response: { 200: z.array(z.object({ email: z.string(), name: z.string(), role: z.string() })) } } }, async () => {
          const users = await prisma.user.findMany({ orderBy: [{ role: 'asc' }, { name: 'asc' }] })
          return users.map((u) => ({ email: u.email, name: u.name, role: u.role.toLowerCase() }))
        })
      }
      await api.register(async (secured) => {
        addAuthHook(secured, authVerifier, { resolve: enrollment.resolveActor })
        enrollment.registerRoutes(secured)
        scheduling.registerRoutes(secured)
        notifications.registerRoutes(secured)
      })
    },
    { prefix: '/api/v1' },
  )
  return app
}

export { createPrisma }
