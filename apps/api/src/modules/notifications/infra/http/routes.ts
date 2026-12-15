import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { actorOf } from '../../../../platform/auth/guards'
import { DomainError, problemSchema } from '../../../../platform/errors'
import type { NotificationRepository, NotificationView } from '../../domain/notification'

const notificationSchema = z.object({
  id: z.uuid(), type: z.enum(['SESSION_BOOKED', 'SESSION_CANCELLED']),
  payload: z.record(z.string(), z.unknown()), readAt: z.iso.datetime().nullable(), createdAt: z.iso.datetime(),
})
const out = (n: NotificationView) => ({ ...n, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() })
const problems = { 401: problemSchema, 403: problemSchema, 404: problemSchema }

export function notificationRoutes(app: FastifyInstance, repo: NotificationRepository, now: () => Date) {
  const r = app.withTypeProvider<ZodTypeProvider>()
  const tags = ['Notifications']

  r.get(
    '/notifications',
    {
      schema: {
        tags, summary: 'My notifications', operationId: 'listNotifications',
        querystring: z.object({ unread: z.enum(['true', 'false']).optional() }),
        response: { 200: z.object({ items: z.array(notificationSchema), unreadCount: z.number().int() }), ...problems },
      },
    },
    async (req) => {
      const { items, unreadCount } = await repo.list(actorOf(req).userId, req.query.unread === 'true')
      return { items: items.map(out), unreadCount }
    },
  )

  r.post(
    '/notifications/:id/read',
    { schema: { tags, summary: 'Mark a notification read', operationId: 'markNotificationRead', params: z.object({ id: z.uuid() }), response: { 200: notificationSchema, ...problems } } },
    async (req) => {
      const n = await repo.markRead(actorOf(req).userId, req.params.id, now())
      if (!n) throw new DomainError('NOT_FOUND', 'Notification not found.')
      return out(n)
    },
  )
}
