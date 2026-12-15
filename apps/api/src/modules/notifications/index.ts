// Public surface of the Notifications module.
import type { FastifyInstance } from 'fastify'
import type { Clock } from '../../platform/clock'
import type { Db } from '../../platform/db'
import type { EventBus } from '../../platform/events'
import { onSessionBooked, onSessionCancelled } from './application/handlers'
import type { NotificationChannel } from './domain/notification'
import { InAppChannel } from './infra/inAppChannel'
import { notificationRoutes } from './infra/http/routes'
import { PrismaNotificationRepository } from './infra/prismaNotificationRepository'

export function createNotificationsModule(deps: { db: Db; bus: EventBus; clock: Clock; channel?: NotificationChannel }) {
  const channel = deps.channel ?? new InAppChannel(deps.db)
  deps.bus.subscribe('SessionBooked', onSessionBooked(channel))
  deps.bus.subscribe('SessionCancelled', onSessionCancelled(channel))
  const repo = new PrismaNotificationRepository(deps.db)
  return { registerRoutes: (app: FastifyInstance) => notificationRoutes(app, repo, () => deps.clock.now()) }
}
