import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { parseConfig } from '../../platform/config'
import { buildTestApp, createAdmin, createCoach, createStudent, FakeClerkVerifier, testPrisma, truncate } from '../helpers'

const db = testPrisma()
beforeEach(() => truncate(db))
afterAll(() => db.$disconnect())

describe('authentication and roles (dev adapter)', () => {
  it('401 without a token, as problem+json', async () => {
    const { app } = await buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/api/v1/me' })
    expect(res.statusCode).toBe(401)
    expect(res.headers['content-type']).toContain('application/problem+json')
    expect(res.json().code).toBe('UNAUTHENTICATED')
  })
  it('403 NOT_REGISTERED for an unknown email', async () => {
    const { app } = await buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: 'Bearer dev:nobody@test.example' } })
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('NOT_REGISTERED')
  })
  it('403 FORBIDDEN on a wrong role; 200 on the right one', async () => {
    const { app } = await buildTestApp()
    const student = await createStudent(db)
    const coach = await createCoach(db)
    const wrong = await app.inject({ method: 'GET', url: '/api/v1/students', headers: { authorization: student.auth } })
    expect(wrong.statusCode).toBe(403)
    expect(wrong.json().code).toBe('FORBIDDEN')
    const blocks = await app.inject({ method: 'GET', url: '/api/v1/coaches/me/blocks?from=2027-01-05T00:00:00Z&to=2027-01-06T00:00:00Z', headers: { authorization: student.auth } })
    expect(blocks.statusCode).toBe(403)
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: coach.auth } })
    expect(me.json()).toMatchObject({ role: 'coach', email: coach.email })
  })
  it('validation errors are problem+json with code VALIDATION_ERROR', async () => {
    const { app } = await buildTestApp()
    const admin = await createAdmin(db)
    const res = await app.inject({ method: 'POST', url: '/api/v1/students', headers: { authorization: admin.auth }, payload: { name: '', email: 'nope' } })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('VALIDATION_ERROR')
    expect(res.json().errors.length).toBeGreaterThan(0)
  })
  it('PATCH /me validates the zone and confirms it', async () => {
    const { app } = await buildTestApp()
    const s = await createStudent(db)
    const bad = await app.inject({ method: 'PATCH', url: '/api/v1/me', headers: { authorization: s.auth }, payload: { timezone: 'Mars/Base' } })
    expect(bad.statusCode).toBe(400)
    const ok = await app.inject({ method: 'PATCH', url: '/api/v1/me', headers: { authorization: s.auth }, payload: { timezone: 'Europe/Paris' } })
    expect(ok.json()).toMatchObject({ timezone: 'Europe/Paris', timezoneConfirmed: true })
  })
})

describe('Clerk identity linking (fake identity)', () => {
  it('links on first request by verified email, then works by Clerk id alone', async () => {
    const { app } = await buildTestApp({ authVerifier: new FakeClerkVerifier() })
    const s = await createStudent(db)
    const first = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer clerk:user_1:${s.email}` } })
    expect(first.statusCode).toBe(200)
    expect((await db.user.findUnique({ where: { id: s.id } }))?.clerkUserId).toBe('user_1')
    const again = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: 'Bearer clerk:user_1:other@x.example' } })
    expect(again.statusCode).toBe(200)
    expect(again.json().email).toBe(s.email)
  })
  it('rejects a second Clerk account with an email already linked elsewhere', async () => {
    const { app } = await buildTestApp({ authVerifier: new FakeClerkVerifier() })
    const s = await createStudent(db)
    await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer clerk:user_1:${s.email}` } })
    const res = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer clerk:user_2:${s.email}` } })
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('NOT_REGISTERED')
  })
  it('NOT_REGISTERED for a Clerk user whose email has no profile', async () => {
    const { app } = await buildTestApp({ authVerifier: new FakeClerkVerifier() })
    const res = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: 'Bearer clerk:user_9:ghost@test.example' } })
    expect(res.json().code).toBe('NOT_REGISTERED')
  })
})

describe('config', () => {
  it('refuses AUTH_MODE=dev with NODE_ENV=production', () => {
    expect(() => parseConfig({ NODE_ENV: 'production', AUTH_MODE: 'dev', DATABASE_URL: 'postgresql://x' })).toThrow(/AUTH_MODE=dev/)
  })
  it('requires Clerk keys in clerk mode', () => {
    expect(() => parseConfig({ AUTH_MODE: 'clerk', DATABASE_URL: 'postgresql://x' })).toThrow(/CLERK_SECRET_KEY/)
  })
})
