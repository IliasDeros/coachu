import { describe, expect, it } from 'vitest'
import { formatDate, formatTime } from './format'
import { dayKey, dayRangeUtc, groupByDay, monthRangeUtc } from './ranges'

const now = new Date('2027-01-04T12:00:00Z')

describe('monthRangeUtc', () => {
  it('covers a mid-horizon month in each zone (month starts at local midnight)', () => {
    expect(monthRangeUtc(2027, 2, 'America/Toronto', now)).toEqual({ from: '2027-02-01T05:00:00.000Z', to: '2027-03-01T05:00:00.000Z' })
    const van = monthRangeUtc(2027, 2, 'America/Vancouver', now)! // offset depends on tz data (BC may be on permanent DST)
    expect(formatTime(van.from, 'America/Vancouver')).toBe('00:00')
    expect(formatDate(van.from, 'America/Vancouver')).toBe('01-02-2027')
    expect(formatDate(van.to, 'America/Vancouver')).toBe('01-03-2027')
    expect(monthRangeUtc(2027, 2, 'Europe/Paris', now)).toEqual({ from: '2027-01-31T23:00:00.000Z', to: '2027-02-28T23:00:00.000Z' })
  })
  it('clamps the current month to now and the last month to the horizon', () => {
    expect(monthRangeUtc(2027, 1, 'America/Toronto', now)).toEqual({ from: now.toISOString(), to: '2027-02-01T05:00:00.000Z' })
    expect(monthRangeUtc(2027, 3, 'America/Toronto', now)?.to).toBe('2027-03-01T12:00:00.000Z')
  })
  it('returns null for months entirely outside the window', () => {
    expect(monthRangeUtc(2026, 12, 'America/Toronto', now)).toBeNull()
    expect(monthRangeUtc(2027, 6, 'America/Toronto', now)).toBeNull()
  })
})

describe('dayRangeUtc and groupByDay', () => {
  it('computes a local day (DST aware)', () => {
    expect(dayRangeUtc('2027-03-14', 'America/Toronto')).toEqual({ from: '2027-03-14T05:00:00.000Z', to: '2027-03-15T04:00:00.000Z' })
  })
  it('puts a late-evening Toronto slot on the right local day for a Paris viewer', () => {
    const slot = { startsAt: '2027-01-05T02:00:00.000Z' } // 21:00 on Jan 4 in Toronto, 03:00 on Jan 5 in Paris
    expect(dayKey(slot.startsAt, 'America/Toronto')).toBe('2027-01-04')
    expect([...groupByDay([slot], 'Europe/Paris').keys()]).toEqual(['2027-01-05'])
    expect([...groupByDay([slot], 'America/Toronto').keys()]).toEqual(['2027-01-04'])
  })
})
