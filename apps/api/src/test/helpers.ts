import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app'
import { FakeClock } from '../platform/clock'
import { createPrisma, type Db } from '../platform/db'
import { InProcessEventBus } from '../platform/events'
import { DevAuthVerifier } from '../platform/auth/dev'
import type { AuthIdentity, AuthVerifier } from '../platform/auth/types'
import { TEST_DATABASE_URL } from './testEnv'

export const NOW = new Date('2027-01-04T12:00:00.000Z') // a Monday
export const HOUR = 3_600_000
export const DAY = 24 * HOUR

let sharedPrisma: Db | undefined
export function testPrisma(): Db {
  sharedPrisma ??= createPrisma(TEST_DATABASE_URL)
  return sharedPrisma
}

export async function truncate(db: Db = testPrisma()) {
  await db.$executeRawUnsafe('TRUNCATE "Notification", "Booking", "AvailabilityBlock", "Coach", "Student", "User" RESTART IDENTITY CASCADE')
}

export async function buildTestApp(opts: { authVerifier?: AuthVerifier; clock?: FakeClock } = {}) {
  const prisma = testPrisma()
  const clock = opts.clock ?? new FakeClock(NOW)
  const bus = new InProcessEventBus({ error: () => {} })
  const app: FastifyInstance = await buildApp({
    prisma, clock, bus, logger: false,
    authVerifier: opts.authVerifier ?? new DevAuthVerifier(),
    config: { AUTH_MODE: 'dev', LOG_LEVEL: 'silent' },
  })
  await app.ready()
  return { app, prisma, clock, bus }
}

let counter = 0
export async function createCoach(db: Db, name = 'Coach', timezone = 'America/Toronto') {
  const email = `coach${++counter}@test.example`
  const user = await db.user.create({ data: { email, name, role: 'COACH', timezone, coach: { create: {} } } })
  return { id: user.id, email, auth: `Bearer dev:${email}` }
}
export async function createStudent(db: Db, name = 'Student', status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE') {
  const email = `student${++counter}@test.example`
  const user = await db.user.create({ data: { email, name, role: 'STUDENT', student: { create: { status } } } })
  return { id: user.id, email, auth: `Bearer dev:${email}` }
}
export async function createAdmin(db: Db) {
  const email = `admin${++counter}@test.example`
  const user = await db.user.create({ data: { email, name: 'Admin', role: 'ENROLLMENT_ADMIN' } })
  return { id: user.id, email, auth: `Bearer dev:${email}` }
}
export async function createBlock(db: Db, coachId: string, startsAt: Date, minutes = 60) {
  return db.availabilityBlock.create({ data: { coachId, startsAt, endsAt: new Date(startsAt.getTime() + minutes * 60_000) } })
}

export class FakeClerkVerifier implements AuthVerifier {
  /** Maps a bearer token to a fake Clerk identity: `Bearer clerk:<externalId>:<email>`. */
  async authenticate(req: Parameters<AuthVerifier['authenticate']>[0]): Promise<AuthIdentity | null> {
    const h = req.headers.authorization
    if (!h?.startsWith('Bearer clerk:')) return null
    const [externalId, email] = h.slice('Bearer clerk:'.length).split(':')
    return { provider: 'clerk', externalId, getVerifiedEmail: async () => email!.toLowerCase() }
  }
}
