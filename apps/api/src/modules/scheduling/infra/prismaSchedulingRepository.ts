import type { Db, Tx } from '../../../platform/db'
import { transaction } from '../../../platform/db'
import { DomainError, isBookingCodeCollision, isExclusionViolation, isUniqueViolation } from '../../../platform/errors'
import { generateBookingCode } from '../domain/bookingCode'
import type { Block, Booking } from '../domain/rules'
import type { BookingWithBlock, SchedulingRepository, SchedulingTx } from '../application/ports'

const toBlock = (b: { id: string; coachId: string; startsAt: Date; endsAt: Date; deletedAt: Date | null }): Block => ({
  id: b.id, coachId: b.coachId, startsAt: b.startsAt, endsAt: b.endsAt, deletedAt: b.deletedAt,
})
const toBooking = (b: Booking): Booking => ({
  id: b.id, code: b.code, blockId: b.blockId, studentId: b.studentId, status: b.status,
  createdAt: b.createdAt, cancelledAt: b.cancelledAt,
})

class PrismaTx implements SchedulingTx {
  constructor(private tx: Tx) {}

  async lockStudent(studentId: string) {
    await this.tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${studentId}, 0))`
  }
  async lockBlock(blockId: string) {
    const rows = await this.tx.$queryRaw<{ id: string }[]>`SELECT id FROM "AvailabilityBlock" WHERE id = ${blockId}::uuid AND "deletedAt" IS NULL FOR UPDATE`
    if (rows.length === 0) return null
    return this.getBlock(blockId)
  }
  async lockStudentBooking(bookingId: string, studentId: string) {
    const rows = await this.tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid AND "studentId" = ${studentId}::uuid FOR UPDATE`
    return rows.length === 0 ? null : this.getBooking(bookingId)
  }
  async lockCoachBooking(bookingId: string, coachId: string) {
    const rows = await this.tx.$queryRaw<{ id: string }[]>`
      SELECT b.id FROM "Booking" b JOIN "AvailabilityBlock" a ON a.id = b."blockId"
      WHERE b.id = ${bookingId}::uuid AND a."coachId" = ${coachId}::uuid FOR UPDATE OF b`
    return rows.length === 0 ? null : this.getBooking(bookingId)
  }
  private async getBooking(bookingId: string) {
    const b = await this.tx.booking.findUnique({ where: { id: bookingId } })
    return b ? toBooking(b) : null
  }
  async getBlock(blockId: string) {
    const b = await this.tx.availabilityBlock.findUnique({ where: { id: blockId } })
    return b ? toBlock(b) : null
  }
  async activeBookingForBlock(blockId: string) {
    const b = await this.tx.booking.findFirst({ where: { blockId, status: 'BOOKED' } })
    return b ? toBooking(b) : null
  }
  countUpcomingBookings(studentId: string, now: Date) {
    return this.tx.booking.count({ where: { studentId, status: 'BOOKED', block: { startsAt: { gt: now } } } })
  }
  async findOverlappingBooking(studentId: string, startsAt: Date, endsAt: Date) {
    const b = await this.tx.booking.findFirst({
      where: { studentId, status: 'BOOKED', block: { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } },
      include: { block: true },
    })
    return b ? { ...toBooking(b), startsAt: b.block.startsAt, endsAt: b.block.endsAt } : null
  }
  async insertBooking(input: { code: string; blockId: string; studentId: string }) {
    // A failed statement aborts a Postgres transaction, so a code collision is
    // retried with a savepoint-free approach: probe for the code first.
    let code = input.code
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!(await this.tx.booking.findUnique({ where: { code } }))) break
      code = generateBookingCode()
    }
    try {
      return toBooking(await this.tx.booking.create({ data: { code, blockId: input.blockId, studentId: input.studentId } }))
    } catch (err) {
      if (isBookingCodeCollision(err)) throw err
      if (isUniqueViolation(err)) throw new DomainError('SLOT_TAKEN', 'Someone else booked this time first.')
      throw err
    }
  }
  async cancelBooking(bookingId: string, at: Date) {
    return toBooking(await this.tx.booking.update({ where: { id: bookingId }, data: { status: 'CANCELLED', cancelledAt: at } }))
  }
  async softDeleteBlock(blockId: string, at: Date) {
    await this.tx.availabilityBlock.update({ where: { id: blockId }, data: { deletedAt: at } })
  }
  async insertBlocks(coachId: string, blocks: { startsAt: Date; endsAt: Date }[]) {
    // Two concurrent overlapping inserts can deadlock inside the GiST exclusion check.
    // Serialising per coach turns that into a clean 23P01 for the loser.
    await this.tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'blocks:' + coachId}, 0))`
    try {
      const created: Block[] = []
      for (const b of blocks) created.push(toBlock(await this.tx.availabilityBlock.create({ data: { coachId, ...b } })))
      return created
    } catch (err) {
      if (isExclusionViolation(err)) throw new DomainError('BLOCK_OVERLAP', 'That overlaps with another availability block.')
      throw err
    }
  }
}

export class PrismaSchedulingRepository implements SchedulingRepository {
  constructor(private db: Db) {}

  transaction<T>(work: (tx: SchedulingTx) => Promise<T>): Promise<T> {
    return transaction(this.db, (tx) => work(new PrismaTx(tx)))
  }

  async listFreeBlocks(coachId: string, from: Date, to: Date, now: Date) {
    const rows = await this.db.availabilityBlock.findMany({
      where: {
        coachId, deletedAt: null,
        startsAt: { gte: from > now ? from : now, lt: to },
        bookings: { none: { status: 'BOOKED' } },
      },
      orderBy: { startsAt: 'asc' },
    })
    return rows.map(toBlock)
  }

  async listCoachBlocks(coachId: string, from: Date, to: Date) {
    const rows = await this.db.availabilityBlock.findMany({
      where: { coachId, deletedAt: null, startsAt: { gte: from, lt: to } },
      include: { bookings: { where: { status: 'BOOKED' } } },
      orderBy: { startsAt: 'asc' },
    })
    return rows.map((r) => ({ ...toBlock(r), booking: r.bookings[0] ? toBooking(r.bookings[0]) : null }))
  }

  async listBookingsForStudent(studentId: string, scope: 'upcoming' | 'all', now: Date): Promise<BookingWithBlock[]> {
    const rows = await this.db.booking.findMany({
      where: { studentId, ...(scope === 'upcoming' ? { status: 'BOOKED', block: { startsAt: { gt: now } } } : {}) },
      include: { block: true },
      orderBy: scope === 'upcoming' ? { block: { startsAt: 'asc' } } : { createdAt: 'desc' },
    })
    return rows.map((r) => ({ ...toBooking(r), block: toBlock(r.block) }))
  }
}
