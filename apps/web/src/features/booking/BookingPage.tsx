import { useNavigate, useSearch } from '@tanstack/react-router'
import { Alert } from '@/components/ui/alert'
import { useMe } from '@/app/MeContext'
import { useNow } from '@/lib/useNow'
import { text } from '@/messages/strings'
import { formatTime } from '@/time/format'
import { dayKey } from '@/time/ranges'
import { CoachList } from './CoachList'
import { SlotPicker } from './SlotPicker'
import { Stepper } from './Stepper'

export interface BookingSearch { coachId?: string; month?: string; date?: string }

export function BookingPage() {
  const me = useMe()
  const search = useSearch({ from: '/book' }) as BookingSearch
  const navigate = useNavigate({ from: '/book' })
  const now = useNow()
  const month = search.month ?? dayKey(now.toISOString(), me.timezone).slice(0, 7)
  const set = (patch: Partial<BookingSearch>) => navigate({ search: (prev: BookingSearch) => ({ ...prev, ...patch }) })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1"><Stepper step="time" /></div>
        <p className="text-sm text-muted-foreground">{text.booking.yourTime}: {formatTime(now.toISOString(), me.timezone)} {me.timezone}</p>
      </div>
      {me.studentStatus === 'SUSPENDED' && <Alert tone="warn">{text.booking.suspendedBanner}</Alert>}
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <CoachList selectedId={search.coachId} onSelect={(coachId) => set({ coachId, date: undefined })} />
        <div>
          {search.coachId ? (
            <SlotPicker coachId={search.coachId} zone={me.timezone} now={now} month={month} date={search.date} onChange={set} />
          ) : (
            <p className="text-muted-foreground">{text.booking.pickCoach}</p>
          )}
        </div>
      </div>
    </div>
  )
}
