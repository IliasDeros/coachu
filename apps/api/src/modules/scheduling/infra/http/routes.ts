import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { actorOf, requireRole } from '../../../../platform/auth/guards'
import { problemResponses as problems } from '../../../../platform/errors'
import type { SchedulingUseCases } from '../../application/useCases'
import { blockSchema, bookingSchema, coachBlockSchema, createBlocksBody, rangeQuery, slotSchema } from './schemas'

const iso = (d: Date) => d.toISOString()

type BookingView = Awaited<ReturnType<SchedulingUseCases['bookSession']>>
const bookingOut = (b: BookingView) => ({
  id: b.id, code: b.code, status: b.status, startsAt: iso(b.startsAt), endsAt: iso(b.endsAt),
  cancelledAt: b.cancelledAt ? iso(b.cancelledAt) : null, coach: b.coach,
})

export function schedulingRoutes(app: FastifyInstance, uc: SchedulingUseCases) {
  const r = app.withTypeProvider<ZodTypeProvider>()
  const tags = ['Scheduling']

  // Registered before /coaches/:coachId/slots so `me` is never read as an id.
  r.get(
    '/coaches/me/blocks',
    { preHandler: requireRole('coach'), schema: { tags, summary: 'List my availability blocks', operationId: 'listMyBlocks', querystring: rangeQuery, response: { 200: z.array(coachBlockSchema), ...problems } } },
    async (req) => {
      const rows = await uc.listCoachBlocks(actorOf(req).userId, req.query.from, req.query.to)
      return rows.map((b) => ({ id: b.id, startsAt: iso(b.startsAt), endsAt: iso(b.endsAt), booking: b.booking }))
    },
  )

  r.post(
    '/coaches/me/blocks',
    { preHandler: requireRole('coach'), schema: { tags, summary: 'Publish availability blocks', operationId: 'createBlocks', body: createBlocksBody, response: { 201: z.array(blockSchema), ...problems } } },
    async (req, reply) => {
      const created = await uc.createBlocks(actorOf(req).userId, req.body.blocks)
      return reply.status(201).send(created.map((b) => ({ id: b.id, startsAt: iso(b.startsAt), endsAt: iso(b.endsAt) })))
    },
  )

  r.delete(
    '/coaches/me/blocks/:blockId',
    { preHandler: requireRole('coach'), schema: { tags, summary: 'Delete an availability block', operationId: 'deleteBlock', params: z.object({ blockId: z.uuid() }), response: { 204: z.null(), ...problems } } },
    async (req, reply) => {
      await uc.deleteBlock(actorOf(req).userId, req.params.blockId)
      return reply.status(204).send(null)
    },
  )

  r.get(
    '/coaches/:coachId/slots',
    { preHandler: requireRole('student'), schema: { tags, summary: "List a coach's open times", operationId: 'listCoachSlots', params: z.object({ coachId: z.uuid() }), querystring: rangeQuery, response: { 200: z.array(slotSchema), ...problems } } },
    async (req) => {
      const rows = await uc.listFreeSlots(req.params.coachId, req.query.from, req.query.to)
      return rows.map((s) => ({ ...s, startsAt: iso(s.startsAt), endsAt: iso(s.endsAt) }))
    },
  )

  r.post(
    '/bookings',
    { preHandler: requireRole('student'), schema: { tags, summary: 'Book a session', operationId: 'bookSession', body: z.object({ blockId: z.uuid() }), response: { 201: bookingSchema, ...problems } } },
    async (req, reply) => reply.status(201).send(bookingOut(await uc.bookSession(actorOf(req).userId, req.body.blockId))),
  )

  r.get(
    '/bookings/mine',
    { preHandler: requireRole('student'), schema: { tags, summary: 'My sessions', operationId: 'listMyBookings', querystring: z.object({ scope: z.enum(['upcoming', 'all']).default('upcoming') }), response: { 200: z.array(bookingSchema), ...problems } } },
    async (req) => (await uc.listMyBookings(actorOf(req).userId, req.query.scope)).map(bookingOut),
  )

  r.post(
    '/bookings/:id/cancel',
    { preHandler: requireRole('student'), schema: { tags, summary: 'Cancel a session', operationId: 'cancelBooking', params: z.object({ id: z.uuid() }), response: { 200: bookingSchema, ...problems } } },
    async (req) => bookingOut(await uc.cancelSession(actorOf(req).userId, req.params.id)),
  )

  r.post(
    '/coaches/me/bookings/:id/cancel',
    { preHandler: requireRole('coach'), schema: { tags, summary: 'Cancel a student\'s session (coach)', operationId: 'coachCancelBooking', params: z.object({ id: z.uuid() }), response: { 200: bookingSchema, ...problems } } },
    async (req) => bookingOut(await uc.cancelSessionAsCoach(actorOf(req).userId, req.params.id)),
  )
}
