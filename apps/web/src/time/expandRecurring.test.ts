import { describe, expect, it } from 'vitest'
import { formatTime } from './format'
import { expandRecurring, type ExpandInput } from './expandRecurring'

const base: ExpandInput = {
  zone: 'America/Toronto', startDate: '2027-01-04', weeks: 1, weekdays: [1, 2, 3, 4, 5],
  windowStart: '13:00', windowEnd: '17:00', durationMinutes: 60, now: new Date('2027-01-04T12:00:00Z'), horizonWeeks: 8,
}
const starts = (i: Partial<ExpandInput>) => expandRecurring({ ...base, ...i }).blocks.map((b) => b.startsAt)

describe('expandRecurring', () => {
  it('Toronto Mon-Fri 13:00-17:00 in 60 min blocks gives 4 per day with the right UTC offsets', () => {
    const r = expandRecurring(base)
    expect(r.blocks).toHaveLength(20)
    expect(r.skipped).toBe(0)
    expect(r.blocks.slice(0, 4).map((b) => b.startsAt)).toEqual([
      '2027-01-04T18:00:00.000Z', '2027-01-04T19:00:00.000Z', '2027-01-04T20:00:00.000Z', '2027-01-04T21:00:00.000Z',
    ])
  })
  it('keeps 13:00 wall-clock across the Toronto spring-forward date (2027-03-14)', () => {
    const s = starts({ startDate: '2027-03-12', weekdays: [5, 1], windowEnd: '14:00', now: new Date('2027-03-01T00:00:00Z') })
    expect(s).toEqual(['2027-03-12T18:00:00.000Z', '2027-03-15T17:00:00.000Z']) // EST then EDT
  })
  it('keeps 09:00 wall-clock in Vancouver across 2027-03-14 whatever the tz database says about its DST', () => {
    // Offsets are not hard-coded: recent tz data moved British Columbia to permanent daylight time.
    const s = starts({ zone: 'America/Vancouver', startDate: '2027-03-12', weekdays: [5, 1], windowStart: '09:00', windowEnd: '10:00', now: new Date('2027-03-01T00:00:00Z') })
    expect(s.map((iso) => formatTime(iso, 'America/Vancouver'))).toEqual(['09:00', '09:00'])
  })
  it('handles Paris spring-forward (2027-03-28) and fall-back (2027-10-31)', () => {
    const spring = starts({ zone: 'Europe/Paris', startDate: '2027-03-26', weekdays: [5, 1], windowStart: '14:00', windowEnd: '15:00', now: new Date('2027-03-01T00:00:00Z') })
    expect(spring).toEqual(['2027-03-26T13:00:00.000Z', '2027-03-29T12:00:00.000Z'])
    const fall = starts({ zone: 'Europe/Paris', startDate: '2027-10-29', weekdays: [5, 1], windowStart: '14:00', windowEnd: '15:00', now: new Date('2027-10-20T00:00:00Z') })
    expect(fall).toEqual(['2027-10-29T12:00:00.000Z', '2027-11-01T13:00:00.000Z'])
  })
  it('builds 30-minute blocks back to back', () => {
    const s = starts({ weekdays: [1], windowStart: '09:00', windowEnd: '10:30', durationMinutes: 30 })
    expect(s).toEqual(['2027-01-04T14:00:00.000Z', '2027-01-04T14:30:00.000Z', '2027-01-04T15:00:00.000Z'])
  })
  it('drops blocks that do not fit before the window end', () => {
    expect(starts({ weekdays: [1], windowStart: '13:00', windowEnd: '14:30' })).toHaveLength(1)
  })
  it('counts past and beyond-horizon blocks in skipped', () => {
    const past = expandRecurring({ ...base, now: new Date('2027-01-04T19:30:00Z') }) // 18:00Z and 19:00Z already started on Monday
    expect(past.skipped).toBe(2)
    expect(past.blocks).toHaveLength(18)
    const far = expandRecurring({ ...base, startDate: '2027-03-01', now: new Date('2027-01-04T12:00:00Z') }) // beyond 8 weeks
    expect(far.blocks).toHaveLength(0)
    expect(far.skipped).toBe(20)
  })
})
