import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildTestApp, createAdmin, createBlock, createCoach, createStudent, DAY, NOW, testPrisma, truncate } from '../helpers'

const db = testPrisma()
beforeEach(() => truncate(db))
afterAll(() => db.$disconnect())

describe('enrollment admin', () => {
  it('registers, lists, suspends and reactivates (idempotently); refuses duplicate emails', async () => {
    const { app } = await buildTestApp()
    const admin = await createAdmin(db)
    const h = { authorization: admin.auth }
    const created = await app.inject({ method: 'POST', url: '/api/v1/students', headers: h, payload: { name: 'New Kid', email: 'New.Kid@Test.example' } })
    expect(created.statusCode).toBe(201)
    expect(created.json()).toMatchObject({ email: 'new.kid@test.example', status: 'ACTIVE' })
    const dup = await app.inject({ method: 'POST', url: '/api/v1/students', headers: h, payload: { name: 'X', email: 'new.kid@test.example' } })
    expect(dup.statusCode).toBe(409)
    expect(dup.json().code).toBe('EMAIL_TAKEN')
    const id = created.json().id
    for (let i = 0; i < 2; i++) {
      const s = await app.inject({ method: 'POST', url: `/api/v1/students/${id}/suspend`, headers: h })
      expect(s.json().status).toBe('SUSPENDED')
    }
    const r = await app.inject({ method: 'POST', url: `/api/v1/students/${id}/reactivate`, headers: h })
    expect(r.json().status).toBe('ACTIVE')
    const list = await app.inject({ method: 'GET', url: '/api/v1/students', headers: h })
    expect(list.json()).toHaveLength(1)
  })
  it('suspended students can read sessions but not book; reactivation restores booking', async () => {
    const { app } = await buildTestApp()
    const admin = await createAdmin(db), coach = await createCoach(db, 'Coach'), student = await createStudent(db)
    const block = await createBlock(db, coach.id, new Date(NOW.getTime() + 3 * DAY))
    await app.inject({ method: 'POST', url: `/api/v1/students/${student.id}/suspend`, headers: { authorization: admin.auth } })
    const mine = await app.inject({ method: 'GET', url: '/api/v1/bookings/mine', headers: { authorization: student.auth } })
    expect(mine.statusCode).toBe(200)
    const book = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: block.id } })
    expect(book.statusCode).toBe(403)
    expect(book.json().code).toBe('STUDENT_SUSPENDED')
    await app.inject({ method: 'POST', url: `/api/v1/students/${student.id}/reactivate`, headers: { authorization: admin.auth } })
    const again = await app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: student.auth }, payload: { blockId: block.id } })
    expect(again.statusCode).toBe(201)
  })
})
