import { useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { DayPicker } from 'react-day-picker'
import 'react-day-picker/style.css'
import { addWeeks, format, startOfMonth } from 'date-fns'
import { useListCoaches } from '@/api/generated/endpoints/enrollment/enrollment'
import { useListCoachSlots } from '@/api/generated/endpoints/scheduling/scheduling'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { useMe } from '@/app/MeContext'
import { text } from '@/messages/strings'
import { formatTime } from '@/time/format'
import { dayKey, groupByDay, HORIZON_WEEKS, monthRangeUtc } from '@/time/ranges'
import { cityOf } from '@/time/zone'
import { Stepper } from './Stepper'

export interface BookingSearch { coachId?: string; month?: string; date?: string }

export function BookingPage() {
  const me = useMe()
  const search = useSearch({ from: '/book' }) as BookingSearch
  const navigate = useNavigate({ from: '/book' })
  const coaches = useListCoaches()
  const now = useMemo(() => new Date(), [])
  const month = search.month ?? format(now, 'yyyy-MM')
  const [y, m] = month.split('-').map(Number) as [number, number]
  const range = monthRangeUtc(y, m, me.timezone, now)
  const slots = useListCoachSlots(
    search.coachId ?? '',
    range ?? { from: now.toISOString(), to: now.toISOString() },
    { query: { enabled: !!search.coachId && !!range, refetchOnWindowFocus: true } },
  )
  const byDay = useMemo(() => groupByDay(slots.data ?? [], me.timezone), [slots.data, me.timezone])
  const coach = coaches.data?.find((c) => c.id === search.coachId)
  const daySlots = search.date ? (byDay.get(search.date) ?? []) : []
  const set = (patch: Partial<BookingSearch>) => navigate({ search: (prev: BookingSearch) => ({ ...prev, ...patch }) })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1"><Stepper step="time" /></div>
        <p className="text-sm text-muted-foreground">{text.booking.yourTime}: {formatTime(new Date().toISOString(), me.timezone)} {me.timezone}</p>
      </div>
      {me.studentStatus === 'SUSPENDED' && <Alert tone="warn">{text.booking.suspendedBanner}</Alert>}
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <div className="space-y-3">
          <h2 className="font-semibold">{text.booking.pickCoach}</h2>
          {coaches.data?.map((c) => (
            <button key={c.id} className="block w-full text-left" onClick={() => set({ coachId: c.id, date: undefined })}>
              <Card className={c.id === search.coachId ? 'border-primary ring-2 ring-primary' : 'hover:bg-muted'}>
                <CardHeader className="pb-0"><CardTitle>{c.name}</CardTitle></CardHeader>
                <CardContent className="text-sm text-muted-foreground">{cityOf(c.timezone)} · {c.timezone}</CardContent>
              </Card>
            </button>
          ))}
          {coach && search.date && daySlots.length > 0 && (
            <Card><CardHeader><CardTitle>{text.booking.summary}</CardTitle></CardHeader><CardContent className="text-sm">{coach.name}</CardContent></Card>
          )}
        </div>
        <div>
          {!search.coachId ? (
            <p className="text-muted-foreground">{text.booking.pickCoach}</p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
              <DayPicker
                mode="single"
                weekStartsOn={1}
                month={new Date(y, m - 1, 1)}
                onMonthChange={(d) => set({ month: format(d, 'yyyy-MM'), date: undefined })}
                startMonth={startOfMonth(now)}
                endMonth={startOfMonth(addWeeks(now, HORIZON_WEEKS))}
                selected={search.date ? new Date(`${search.date}T00:00:00`) : undefined}
                onSelect={(d) => d && set({ date: format(d, 'yyyy-MM-dd') })}
                disabled={(d) => !byDay.has(format(d, 'yyyy-MM-dd'))}
                modifiers={{ weekend: (d) => d.getDay() === 0 || d.getDay() === 6, today: (d) => format(d, 'yyyy-MM-dd') === dayKey(now.toISOString(), me.timezone) }}
                modifiersClassNames={{ weekend: 'text-weekend', today: 'font-bold' }}
              />
              <div>
                <h2 className="mb-2 font-semibold">{text.booking.startTimes}</h2>
                {slots.isLoading && <p className="text-sm text-muted-foreground">…</p>}
                {!slots.isLoading && byDay.size === 0 && <p className="text-sm text-muted-foreground">{text.booking.noSlots}</p>}
                {byDay.size > 0 && !search.date && <p className="text-sm text-muted-foreground">{text.booking.pickDay}</p>}
                <div className="flex flex-wrap gap-2">
                  {daySlots.map((s) => (
                    <Button
                      key={s.blockId}
                      variant="available"
                      className="h-auto flex-col py-1"
                      onClick={() => navigate({ to: '/book/$coachId/$date/$time', params: { coachId: search.coachId!, date: search.date!, time: formatTime(s.startsAt, me.timezone) } })}
                    >
                      <span>{formatTime(s.startsAt, me.timezone)}</span>
                      <span className="text-[10px] font-normal">{s.durationMinutes} min</span>
                    </Button>
                  ))}
                </div>
                <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><span className="inline-block size-3 rounded bg-available" />{text.booking.legend}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
