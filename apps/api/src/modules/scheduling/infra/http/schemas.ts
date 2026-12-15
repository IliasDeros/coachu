import { z } from 'zod'

export const DURATIONS = [30, 60] as const
const iso = z.iso.datetime({ offset: true }).transform((s) => new Date(s))

export const slotSchema = z.object({ blockId: z.uuid(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), durationMinutes: z.number().int() })
export const createBlocksBody = z.object({
  blocks: z.array(z.object({ startsAt: iso, durationMinutes: z.union([z.literal(30), z.literal(60)]) })).min(1).max(200),
})
export const blockSchema = z.object({ id: z.uuid(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })
export const coachBlockSchema = blockSchema.extend({
  booking: z.object({ id: z.uuid(), code: z.string(), studentName: z.string() }).nullable(),
})
export const bookingSchema = z.object({
  id: z.uuid(), code: z.string(), status: z.enum(['BOOKED', 'CANCELLED']),
  startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), cancelledAt: z.iso.datetime().nullable(),
  coach: z.object({ id: z.uuid(), name: z.string() }),
})
export const rangeQuery = z.object({ from: iso, to: iso })
