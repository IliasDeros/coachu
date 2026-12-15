import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { DayPicker } from 'react-day-picker'
import 'react-day-picker/style.css'
import { addWeeks } from 'date-fns'
import { useListCoachSlots } from '@/api/generated/endpoints/scheduling/scheduling'
import { Button } from '@/components/ui/button'
import { text } from '@/messages/strings'
import { formatTime } from '@/time/format'
import { dateToKey, dayKey, groupByDay, HORIZON_WEEKS, keyToDate, monthRangeUtc } from '@/time/ranges'

const HOUR_MS = 3_600_000

interface Props {
  coachId: string
  zone: string
  now: Date
  /** yyyy-MM */
  month: string
  /** yyyy-MM-dd, a calendar day in `zone` */
  date?: string
  onChange: (patch: { month?: string; date?: string }) => void
}

export function SlotPicker({ coachId, zone, now, month, date, onChange }: Props) {
  const navigate = useNavigate()
  // Hour-granular so the query key does not change every minute; the server clamps to its own clock anyway.
  const hour = Math.floor(now.getTime() / HOUR_MS)
  const queryNow = useMemo(() => new Date(hour * HOUR_MS), [hour])
  const [y, m] = month.split('-').map(Number) as [number, number]
  const range = monthRangeUtc(y, m, zone, queryNow)
  const slots = useListCoachSlots(
    coachId,
    range ?? { from: queryNow.toISOString(), to: queryNow.toISOString() },
    { query: { enabled: !!range, refetchOnWindowFocus: true } },
  )
  const byDay = useMemo(() => groupByDay(slots.data ?? [], zone), [slots.data, zone])
  const daySlots = date ? (byDay.get(date) ?? []) : []
  const todayKey = dayKey(now.toISOString(), zone)

  return (
    <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
      <DayPicker
        mode="single"
        weekStartsOn={1}
        month={new Date(y, m - 1, 1)}
        onMonthChange={(d) => onChange({ month: dateToKey(d).slice(0, 7), date: undefined })}
        startMonth={keyToDate(`${todayKey.slice(0, 7)}-01`)}
        endMonth={keyToDate(`${dayKey(addWeeks(now, HORIZON_WEEKS).toISOString(), zone).slice(0, 7)}-01`)}
        selected={date ? keyToDate(date) : undefined}
        onSelect={(d) => d && onChange({ date: dateToKey(d) })}
        disabled={(d) => !byDay.has(dateToKey(d))}
        modifiers={{ weekend: (d) => d.getDay() === 0 || d.getDay() === 6, today: (d) => dateToKey(d) === todayKey }}
        modifiersClassNames={{ weekend: 'text-weekend', today: 'font-bold' }}
      />
      <div>
        <h2 className="mb-2 font-semibold">{text.booking.startTimes}</h2>
        {slots.isLoading && <p className="text-sm text-muted-foreground">…</p>}
        {!slots.isLoading && byDay.size === 0 && <p className="text-sm text-muted-foreground">{text.booking.noSlots}</p>}
        {byDay.size > 0 && !date && <p className="text-sm text-muted-foreground">{text.booking.pickDay}</p>}
        <div className="flex flex-wrap gap-2">
          {daySlots.map((s) => (
            <Button
              key={s.blockId}
              variant="available"
              className="h-auto flex-col py-1"
              onClick={() => navigate({ to: '/book/$coachId/$date/$time', params: { coachId, date: date!, time: formatTime(s.startsAt, zone) } })}
            >
              <span>{formatTime(s.startsAt, zone)}</span>
              <span className="text-[10px] font-normal">{s.durationMinutes} min</span>
            </Button>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><span className="inline-block size-3 rounded bg-available" />{text.booking.legend}</p>
      </div>
    </div>
  )
}
