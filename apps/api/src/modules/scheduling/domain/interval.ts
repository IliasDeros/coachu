export interface Interval {
  startsAt: Date
  endsAt: Date
}

/** Half-open intervals [start, end): touching intervals do not overlap. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt
}
