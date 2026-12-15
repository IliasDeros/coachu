import { describe, expect, it } from 'vitest'
import { generateBookingCode } from './bookingCode'
import { overlaps } from './interval'
import { assertBlockCreatable, assertBookable, assertCancellable, type Block, type Booking } from './rules'

const t = (iso: string) => new Date(iso)
const NOW = t('2027-01-04T12:00:00Z')
const iv = (s: string, e: string) => ({ startsAt: t(s), endsAt: t(e) })
const block = (s: string, e: string): Block => ({ id: 'b', coachId: 'c', startsAt: t(s), endsAt: t(e), deletedAt: null })
const booking = (status: Booking['status'] = 'BOOKED'): Booking => ({ id: 'k', code: 'abcd1234', blockId: 'b', studentId: 's', status, createdAt: NOW, cancelledAt: null })
const code = (fn: () => void) => { try { fn() } catch (e) { return (e as { code?: string }).code } return undefined }

describe('overlaps', () => {
  it('detects partial, contained and identical overlap', () => {
    expect(overlaps(iv('2027-01-05T13:00Z', '2027-01-05T14:00Z'), iv('2027-01-05T13:30Z', '2027-01-05T14:30Z'))).toBe(true)
    expect(overlaps(iv('2027-01-05T13:00Z', '2027-01-05T15:00Z'), iv('2027-01-05T13:30Z', '2027-01-05T14:00Z'))).toBe(true)
    expect(overlaps(iv('2027-01-05T13:00Z', '2027-01-05T14:00Z'), iv('2027-01-05T13:00Z', '2027-01-05T14:00Z'))).toBe(true)
  })
  it('treats touching intervals as not overlapping (13:00-14:15 and 14:15-14:30)', () => {
    expect(overlaps(iv('2027-01-05T13:00Z', '2027-01-05T14:15Z'), iv('2027-01-05T14:15Z', '2027-01-05T14:30Z'))).toBe(false)
  })
})

describe('assertBlockCreatable', () => {
  it('accepts a future block inside the horizon', () => {
    expect(code(() => assertBlockCreatable(iv('2027-01-05T13:00Z', '2027-01-05T14:00Z'), NOW))).toBeUndefined()
  })
  it('rejects past, beyond 8 weeks, zero and negative length', () => {
    expect(code(() => assertBlockCreatable(iv('2027-01-04T11:00Z', '2027-01-04T12:30Z'), NOW))).toBe('BLOCK_IN_PAST')
    expect(code(() => assertBlockCreatable(iv('2027-03-10T13:00Z', '2027-03-10T14:00Z'), NOW))).toBe('BLOCK_BEYOND_HORIZON')
    expect(code(() => assertBlockCreatable(iv('2027-01-05T13:00Z', '2027-01-05T13:00Z'), NOW))).toBe('VALIDATION_ERROR')
    expect(code(() => assertBlockCreatable(iv('2027-01-05T14:00Z', '2027-01-05T13:00Z'), NOW))).toBe('VALIDATION_ERROR')
  })
})

describe('assertBookable', () => {
  const base = { block: block('2027-01-06T13:00Z', '2027-01-06T14:00Z'), now: NOW, activeBooking: null, upcomingCount: 0, overlappingSession: null }
  it('accepts a free future block', () => expect(code(() => assertBookable(base))).toBeUndefined())
  it('rejects a past slot', () => expect(code(() => assertBookable({ ...base, block: block('2027-01-04T11:00Z', '2027-01-04T12:30Z') }))).toBe('SLOT_IN_PAST'))
  it('rejects a taken slot', () => expect(code(() => assertBookable({ ...base, activeBooking: booking() }))).toBe('SLOT_TAKEN'))
  it('allows 2 upcoming, rejects 3', () => {
    expect(code(() => assertBookable({ ...base, upcomingCount: 2 }))).toBeUndefined()
    expect(code(() => assertBookable({ ...base, upcomingCount: 3 }))).toBe('SESSION_CAP_REACHED')
  })
  it('rejects partial, contained and identical overlap with own session', () => {
    for (const s of [iv('2027-01-06T13:30Z', '2027-01-06T14:30Z'), iv('2027-01-06T12:00Z', '2027-01-06T15:00Z'), iv('2027-01-06T13:00Z', '2027-01-06T14:00Z')]) {
      expect(code(() => assertBookable({ ...base, overlappingSession: s }))).toBe('SESSION_OVERLAP')
    }
  })
  it('allows back-to-back sessions', () => {
    expect(code(() => assertBookable({ ...base, overlappingSession: iv('2027-01-06T12:00Z', '2027-01-06T13:00Z') }))).toBeUndefined()
  })
})

describe('assertCancellable', () => {
  const b = block('2027-01-05T12:00:00.000Z', '2027-01-05T13:00:00.000Z')
  it('allows exactly 24h before', () => expect(code(() => assertCancellable({ booking: booking(), block: b, now: NOW }))).toBeUndefined())
  it('closes 24h minus 1ms before', () => {
    expect(code(() => assertCancellable({ booking: booking(), block: b, now: new Date(NOW.getTime() + 1) }))).toBe('CANCELLATION_WINDOW_CLOSED')
  })
  it('closes after start', () => expect(code(() => assertCancellable({ booking: booking(), block: b, now: t('2027-01-05T12:30Z') }))).toBe('CANCELLATION_WINDOW_CLOSED'))
  it('rejects an already cancelled booking', () => expect(code(() => assertCancellable({ booking: booking('CANCELLED'), block: b, now: NOW }))).toBe('ALREADY_CANCELLED'))
})

describe('generateBookingCode', () => {
  it('is 8 lowercase alphanumerics', () => {
    for (let i = 0; i < 50; i++) expect(generateBookingCode()).toMatch(/^[a-z0-9]{8}$/)
  })
})
