import { getISODay } from 'date-fns'
import { TZDate } from '@date-fns/tz'

export type Duration = 30 | 60
export interface ExpandInput {
  zone: string // the coach's zone
  startDate: string // 'yyyy-MM-dd' in that zone (first day to consider)
  weeks: number // 1..8
  weekdays: (1 | 2 | 3 | 4 | 5 | 6 | 7)[] // ISO weekdays
  windowStart: string // 'HH:mm'
  windowEnd: string // 'HH:mm'
  durationMinutes: Duration
  now: Date
  horizonWeeks: number
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}

/**
 * Expands a weekly pattern into explicit UTC instants, per local day in the coach's zone,
 * so DST days keep the same wall-clock time. Past and beyond-horizon blocks are counted in `skipped`.
 */
export function expandRecurring(input: ExpandInput): { blocks: { startsAt: string; durationMinutes: Duration }[]; skipped: number } {
  const { zone, weeks, weekdays, durationMinutes, now, horizonWeeks } = input
  const [y, m, d] = input.startDate.split('-').map(Number) as [number, number, number]
  const from = minutesOf(input.windowStart)
  const to = minutesOf(input.windowEnd)
  const horizon = now.getTime() + horizonWeeks * 7 * 24 * 3_600_000
  const blocks: { startsAt: string; durationMinutes: Duration }[] = []
  let skipped = 0

  for (let i = 0; i < weeks * 7; i++) {
    const noon = new TZDate(y, m - 1, d + i, 12, 0, 0, zone)
    if (!weekdays.includes(getISODay(noon) as 1)) continue
    for (let min = from; min + durationMinutes <= to; min += durationMinutes) {
      const start = new TZDate(noon.getFullYear(), noon.getMonth(), noon.getDate(), Math.floor(min / 60), min % 60, 0, zone).getTime()
      if (start <= now.getTime() || start > horizon) skipped++
      else blocks.push({ startsAt: new Date(start).toISOString(), durationMinutes })
    }
  }
  return { blocks, skipped }
}
