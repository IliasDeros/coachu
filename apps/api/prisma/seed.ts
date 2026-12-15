// Seed: runs once, on an empty database, through the real use cases so every rule applies.
import 'dotenv/config'
import { TZDate } from '@date-fns/tz'
import { SystemClock } from '../src/platform/clock'
import { createPrisma } from '../src/platform/db'
import { InProcessEventBus } from '../src/platform/events'
import { createEnrollmentModule } from '../src/modules/enrollment'
import { createSchedulingModule } from '../src/modules/scheduling'
import { createNotificationsModule } from '../src/modules/notifications'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) throw new Error('DATABASE_URL is required')
const db = createPrisma(DATABASE_URL)
const clock = new SystemClock()
const bus = new InProcessEventBus()
const HOUR = 3_600_000

async function main() {
  if ((await db.user.count()) > 0) {
    console.log('seed: database is not empty, skipping')
    return
  }
  const enrollment = createEnrollmentModule(db)
  createNotificationsModule({ db, bus, clock })
  const scheduling = createSchedulingModule({ db, clock, bus, enrollment: enrollment.port }).useCases

  // Coaches and the admin exist only through the seed (no screen for them).
  const makeUser = (name: string, email: string, role: 'COACH' | 'ENROLLMENT_ADMIN', timezone: string) =>
    db.user.create({
      data: { name, email, role, timezone, timezoneConfirmed: true, ...(role === 'COACH' ? { coach: { create: {} } } : {}) },
    })
  const alice = await makeUser('Alice Martin', 'alice.coach+clerk_test@example.com', 'COACH', 'America/Toronto')
  const bruno = await makeUser('Bruno Lee', 'bruno.coach+clerk_test@example.com', 'COACH', 'America/Vancouver')
  const chloe = await makeUser('Chloe Dubois', 'chloe.coach+clerk_test@example.com', 'COACH', 'Europe/Paris')
  await makeUser('Ira Admin', 'ira.admin+clerk_test@example.com', 'ENROLLMENT_ADMIN', 'America/Toronto')

  const student = (name: string, email: string, timezone: string) =>
    enrollment.useCases.registerStudent({ name, email: `${email}+clerk_test@example.com`, timezone })
  const dana = await student('Dana Smith', 'dana.student', 'America/Toronto')
  const evan = await student('Evan Brown', 'evan.student', 'America/Vancouver')
  const farah = await student('Farah Khan', 'farah.student', 'Europe/Paris')
  const gabe = await student('Gabe Wilson', 'gabe.student', 'America/Toronto')
  const hana = await student('Hana Park', 'hana.student', 'America/Toronto')
  void dana
  await db.user.updateMany({ where: { role: 'STUDENT' }, data: { timezoneConfirmed: true } })

  // 1. Hana's late-cancel demo: a 60-min block on Alice starting at the next whole hour + 3h.
  const nextHour = Math.ceil(clock.now().getTime() / HOUR) * HOUR
  const [near] = await scheduling.createBlocks(alice.id, [{ startsAt: new Date(nextHour + 3 * HOUR), durationMinutes: 60 }])
  await scheduling.bookSession(hana.id, near!.id)

  // 2. Weekday blocks for the next 14 days, in each coach's local hours. Candidates overlapping existing blocks are skipped.
  const existing = await db.availabilityBlock.findMany()
  const overlapsExisting = (coachId: string, s: Date, e: Date) =>
    existing.some((b) => b.coachId === coachId && b.startsAt < e && s < b.endsAt)
  const plan = (zone: string, windows: [number, number][], minutes: 30 | 60) => {
    const out: { startsAt: Date; durationMinutes: 30 | 60 }[] = []
    const today = new TZDate(clock.now().getTime(), zone)
    for (let d = 0; d < 14; d++) {
      const day = new TZDate(today.getFullYear(), today.getMonth(), today.getDate() + d, 12, zone)
      if (day.getDay() === 0 || day.getDay() === 6) continue
      for (const [from, to] of windows) {
        for (let m = from * 60; m + minutes <= to * 60; m += minutes) {
          const start = new TZDate(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60, 0, zone)
          out.push({ startsAt: new Date(start.getTime()), durationMinutes: minutes })
        }
      }
    }
    return out
  }
  const publish = async (coachId: string, items: ReturnType<typeof plan>) => {
    const now = clock.now()
    const usable = items.filter((i) => {
      const end = new Date(i.startsAt.getTime() + i.durationMinutes * 60_000)
      return i.startsAt > now && !overlapsExisting(coachId, i.startsAt, end)
    })
    for (let i = 0; i < usable.length; i += 150) await scheduling.createBlocks(coachId, usable.slice(i, i + 150))
  }
  await publish(alice.id, plan('America/Toronto', [[9, 12], [13, 17]], 60))
  await publish(bruno.id, plan('America/Vancouver', [[9, 15]], 30))
  await publish(chloe.id, plan('Europe/Paris', [[14, 18]], 60))

  // 3. Bookings, always on blocks more than 48h away so demos can still cancel them.
  const far = new Date(clock.now().getTime() + 48 * HOUR)
  const slotsOf = async (coachId: string) =>
    (await scheduling.listFreeSlots(coachId, far, new Date(far.getTime() + 14 * 24 * HOUR))).filter((s) => s.startsAt > far)
  const aliceSlots = await slotsOf(alice.id)
  await scheduling.bookSession(evan.id, (await slotsOf(bruno.id))[0]!.blockId)
  await scheduling.bookSession(farah.id, (await slotsOf(chloe.id))[0]!.blockId)
  // Gabe: three sessions on distinct Alice blocks (different days, so none overlap).
  const pickedDays = new Set<string>()
  for (const slot of aliceSlots) {
    const day = slot.startsAt.toISOString().slice(0, 10)
    if (pickedDays.has(day)) continue
    pickedDays.add(day)
    await scheduling.bookSession(gabe.id, slot.blockId)
    if (pickedDays.size === 3) break
  }
  await enrollment.useCases.suspend(farah.id) // suspended after booking: keeps the session, cannot book more

  console.log('seed: done')
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
