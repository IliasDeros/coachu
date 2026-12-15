import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildTestApp, createBlock, createCoach, createStudent, DAY, HOUR, NOW, testPrisma, truncate } from '../helpers'

const db = testPrisma()
beforeEach(() => truncate(db))
afterAll(() => db.$disconnect())
const at = (ms: number) => new Date(NOW.getTime() + ms)
const range = `from=${encodeURIComponent(NOW.toISOString())}&to=${encodeURIComponent(at(30 * DAY).toISOString())}`

describe('end-to-end flow', () => {
  it('coach publishes, student books, sees it, cancels, slot reappears; notifications follow', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db, 'Alice'), student = await createStudent(db, 'Dana')
    const C = { authorization: coach.auth }, S = { authorization: student.auth }

    const created = await app.inject({ method: 'POST', url: '/api/v1/coaches/me/blocks', headers: C, payload: { blocks: [{ startsAt: at(3 * DAY).toISOString(), durationMinutes: 60 }, { startsAt: at(3 * DAY + 2 * HOUR).toISOString(), durationMinutes: 30 }] } })
    expect(created.statusCode).toBe(201)

    const slots = await app.inject({ method: 'GET', url: `/api/v1/coaches/${coach.id}/slots?${range}`, headers: S })
    expect(slots.json()).toHaveLength(2)
    expect(slots.json()[0].durationMinutes).toBe(60)

    const book = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: S, payload: { blockId: slots.json()[0].blockId } })
    expect(book.statusCode).toBe(201)
    expect(book.json().code).toMatch(/^[a-z0-9]{8}$/)

    const mine = await app.inject({ method: 'GET', url: '/api/v1/bookings/mine', headers: S })
    expect(mine.json()).toHaveLength(1)
    expect(mine.json()[0].coach.name).toBe('Alice')
    const coachView = await app.inject({ method: 'GET', url: `/api/v1/coaches/me/blocks?${range}`, headers: C })
    expect(coachView.json()[0].booking.studentName).toBe('Dana')

    const cancel = await app.inject({ method: 'POST', url: `/api/v1/bookings/${book.json().id}/cancel`, headers: S })
    expect(cancel.statusCode).toBe(200)
    expect(cancel.json().status).toBe('CANCELLED')
    const slots2 = await app.inject({ method: 'GET', url: `/api/v1/coaches/${coach.id}/slots?${range}`, headers: S })
    expect(slots2.json()).toHaveLength(2)

    const notes = await app.inject({ method: 'GET', url: '/api/v1/notifications', headers: S })
    expect(notes.json().items.map((n: { type: string }) => n.type).sort()).toEqual(['SESSION_BOOKED', 'SESSION_CANCELLED'])
    expect(notes.json().unreadCount).toBe(2)
    const coachNotes = await app.inject({ method: 'GET', url: '/api/v1/notifications', headers: C })
    expect(coachNotes.json().items).toHaveLength(0)

    const read = await app.inject({ method: 'POST', url: `/api/v1/notifications/${notes.json().items[0].id}/read`, headers: S })
    expect(read.json().readAt).not.toBeNull()
    const unread = await app.inject({ method: 'GET', url: '/api/v1/notifications?unread=true', headers: S })
    expect(unread.json()).toMatchObject({ unreadCount: 1 })
    expect(unread.json().items).toHaveLength(1)
  })

  it('coach cancels inside the 24h window; only the owning coach can; student is notified', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), other = await createCoach(db), student = await createStudent(db), rival = await createStudent(db)
    const block = await createBlock(db, coach.id, at(5 * HOUR))
    const book = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: block.id } })
    const url = `/api/v1/coaches/me/bookings/${book.json().id}/cancel`

    expect((await app.inject({ method: 'POST', url, headers: { authorization: other.auth } })).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url, headers: { authorization: student.auth } })).statusCode).toBe(403)
    // a student cannot cancel someone else's booking either
    expect((await app.inject({ method: 'POST', url: `/api/v1/bookings/${book.json().id}/cancel`, headers: { authorization: rival.auth } })).statusCode).toBe(404)

    const res = await app.inject({ method: 'POST', url, headers: { authorization: coach.auth } })
    expect(res.statusCode).toBe(200)
    expect(res.json().status).toBe('CANCELLED')
    const slots = await app.inject({ method: 'GET', url: `/api/v1/coaches/${coach.id}/slots?${range}`, headers: { authorization: student.auth } })
    expect(slots.json()).toHaveLength(0) // the block is withdrawn, not reopened
    const notes = await app.inject({ method: 'GET', url: '/api/v1/notifications', headers: { authorization: student.auth } })
    expect(notes.json().items.find((n: { type: string }) => n.type === 'SESSION_CANCELLED').payload.cancelledBy).toBe('coach')
    expect((await app.inject({ method: 'POST', url, headers: { authorization: coach.auth } })).statusCode).toBe(409)
  })

  it('late cancel gives 409 CANCELLATION_WINDOW_CLOSED as problem+json', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), student = await createStudent(db)
    const block = await createBlock(db, coach.id, at(5 * HOUR))
    const book = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: block.id } })
    expect(book.statusCode).toBe(201)
    const res = await app.inject({ method: 'POST', url: `/api/v1/bookings/${book.json().id}/cancel`, headers: { authorization: student.auth } })
    expect(res.statusCode).toBe(409)
    expect(res.headers['content-type']).toContain('application/problem+json')
    expect(res.json().code).toBe('CANCELLATION_WINDOW_CLOSED')
  })

  it('fourth booking gives SESSION_CAP_REACHED', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), student = await createStudent(db)
    const blocks = await Promise.all([2, 3, 4, 5].map((d) => createBlock(db, coach.id, at(d * DAY))))
    const codes: number[] = []
    for (const b of blocks) codes.push((await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: b.id } })).statusCode)
    expect(codes).toEqual([201, 201, 201, 409])
  })

  it('overlapping block of a second coach gives SESSION_OVERLAP', async () => {
    const { app } = await buildTestApp()
    const c1 = await createCoach(db), c2 = await createCoach(db), student = await createStudent(db)
    const b1 = await createBlock(db, c1.id, at(2 * DAY)), b2 = await createBlock(db, c2.id, at(2 * DAY + 30 * 60_000))
    await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: b1.id } })
    const res = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: b2.id } })
    expect(res.statusCode).toBe(409)
    expect(res.headers['content-type']).toContain('application/problem+json')
    expect(res.json().code).toBe('SESSION_OVERLAP')
  })

  it('deleting a booked block gives 409; students cannot call coach routes; overlapping publishes give 409', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), student = await createStudent(db)
    const block = await createBlock(db, coach.id, at(2 * DAY))
    await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: block.id } })
    const del = await app.inject({ method: 'DELETE', url: `/api/v1/coaches/me/blocks/${block.id}`, headers: { authorization: coach.auth } })
    expect(del.statusCode).toBe(409)
    expect(del.json().code).toBe('BLOCK_HAS_BOOKING')
    const forbidden = await app.inject({ method: 'POST', url: '/api/v1/coaches/me/blocks', headers: { authorization: student.auth }, payload: { blocks: [{ startsAt: at(DAY).toISOString(), durationMinutes: 30 }] } })
    expect(forbidden.statusCode).toBe(403)
    const overlap = await app.inject({ method: 'POST', url: '/api/v1/coaches/me/blocks', headers: { authorization: coach.auth }, payload: { blocks: [{ startsAt: at(2 * DAY + 30 * 60_000).toISOString(), durationMinutes: 30 }] } })
    expect(overlap.json().code).toBe('BLOCK_OVERLAP')
    const bad = await app.inject({ method: 'POST', url: '/api/v1/coaches/me/blocks', headers: { authorization: coach.auth }, payload: { blocks: [{ startsAt: at(DAY).toISOString(), durationMinutes: 45 }] } })
    expect(bad.statusCode).toBe(400)
  })

  it('a coach can delete a free block', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db)
    const block = await createBlock(db, coach.id, at(2 * DAY))
    const del = await app.inject({ method: 'DELETE', url: `/api/v1/coaches/me/blocks/${block.id}`, headers: { authorization: coach.auth } })
    expect(del.statusCode).toBe(204)
  })
})

describe('docs', () => {
  it('serves Swagger UI and an OpenAPI doc with durationMinutes enum [30, 60]', async () => {
    const { app } = await buildTestApp()
    expect((await app.inject({ method: 'GET', url: '/docs' })).statusCode).toBeLessThan(400)
    const spec = JSON.stringify(app.swagger())
    expect(spec).toMatch(/"durationMinutes":\{[^}]*"enum":\[30,60\]|"durationMinutes":\{"anyOf"|"enum":\[30,60\]/)
    expect((await app.inject({ method: 'GET', url: '/health' })).json()).toEqual({ status: 'ok' })
  })
})
