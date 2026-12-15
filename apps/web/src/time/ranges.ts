import { format } from 'date-fns'
import { tz, TZDate } from '@date-fns/tz'

export const HORIZON_WEEKS = 8
const WEEK_MS = 7 * 24 * 3_600_000

/** Calendar-date key (yyyy-MM-dd) <-> a browser-local Date at midnight. Keys are zone-free labels, which is what DayPicker cells are. */
export const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d)
}
export const dateToKey = (d: Date) => format(d, 'yyyy-MM-dd')

export const dayKey = (iso: string, zone: string) => format(new Date(iso), 'yyyy-MM-dd', { in: tz(zone) })

/** UTC range covering the visible calendar month in `zone`, clamped to now..horizon. null when nothing is bookable. */
export function monthRangeUtc(year: number, month: number, zone: string, now: Date): { from: string; to: string } | null {
  const start = new TZDate(year, month - 1, 1, 0, 0, 0, zone).getTime()
  const end = new TZDate(year, month, 1, 0, 0, 0, zone).getTime()
  const from = Math.max(start, now.getTime())
  const to = Math.min(end, now.getTime() + HORIZON_WEEKS * WEEK_MS)
  if (to <= from) return null
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
}

/** UTC range of one local day (midnight to next midnight) in `zone`. dateKey is yyyy-MM-dd. */
export function dayRangeUtc(dateKey: string, zone: string): { from: string; to: string } {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number]
  return {
    from: new Date(new TZDate(y, m - 1, d, 0, 0, 0, zone).getTime()).toISOString(),
    to: new Date(new TZDate(y, m - 1, d + 1, 0, 0, 0, zone).getTime()).toISOString(),
  }
}

export function groupByDay<T extends { startsAt: string }>(items: T[], zone: string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const key = dayKey(item.startsAt, zone)
    map.set(key, [...(map.get(key) ?? []), item])
  }
  return map
}
