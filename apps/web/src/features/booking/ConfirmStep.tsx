import { useParams, useNavigate, Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useListCoaches } from '@/api/generated/endpoints/enrollment/enrollment'
import { useBookSession, useListCoachSlots } from '@/api/generated/endpoints/scheduling/scheduling'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useMe } from '@/app/MeContext'
import { errorCode, messageForError } from '@/messages/errors'
import { text } from '@/messages/strings'
import { formatDate, formatTime } from '@/time/format'
import { dayKey, dayRangeUtc } from '@/time/ranges'
import { Stepper } from './Stepper'

const BLOCKING = ['STUDENT_SUSPENDED', 'SESSION_CAP_REACHED', 'SESSION_OVERLAP']
// The chosen time is gone: send the student back to pick another.
const SLOT_GONE = ['SLOT_TAKEN', 'SLOT_IN_PAST']

export function ConfirmStep() {
  const me = useMe()
  const { coachId, date, time } = useParams({ from: '/book/$coachId/$date/$time' })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const coaches = useListCoaches()
  const slots = useListCoachSlots(coachId, dayRangeUtc(date, me.timezone))
  const slot = slots.data?.find((s) => dayKey(s.startsAt, me.timezone) === date && formatTime(s.startsAt, me.timezone) === time)
  const coach = coaches.data?.find((c) => c.id === coachId)
  const book = useBookSession({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries()
        toast.success(text.booking.booked)
        void navigate({ to: '/sessions' })
      },
      onError: (err) => {
        if (SLOT_GONE.includes(errorCode(err) ?? '')) {
          toast.error(messageForError(err))
          void queryClient.invalidateQueries()
          void navigate({ to: '/book', search: { coachId, month: date.slice(0, 7), date } })
        }
      },
    },
  })
  const blocked = BLOCKING.includes(errorCode(book.error) ?? '')

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Stepper step="confirm" />
      {slots.isSuccess && !slot ? (
        <Alert tone="warn">
          {text.booking.gone}{' '}
          <Link to="/book" search={{ coachId, month: date.slice(0, 7), date }} className="underline">{text.booking.backToTimes}</Link>
        </Alert>
      ) : (
        <Card>
          <CardHeader><CardTitle>{text.booking.summary}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
              <dt className="text-muted-foreground">Student</dt><dd>{me.name} ({me.email})</dd>
              <dt className="text-muted-foreground">Coach</dt><dd>{coach?.name ?? '…'}</dd>
              {slot && (
                <>
                  <dt className="text-muted-foreground">Date</dt><dd>{formatDate(slot.startsAt, me.timezone)}</dd>
                  <dt className="text-muted-foreground">Time</dt><dd>{formatTime(slot.startsAt, me.timezone)} – {formatTime(slot.endsAt, me.timezone)} ({me.timezone})</dd>
                  <dt className="text-muted-foreground">Duration</dt><dd>{slot.durationMinutes} min</dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
      )}
      {book.error && !SLOT_GONE.includes(errorCode(book.error) ?? '') && <Alert tone="error">{messageForError(book.error)}</Alert>}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => navigate({ to: '/book', search: { coachId, month: date.slice(0, 7), date } })}>{text.booking.back}</Button>
        <Button disabled={!slot || book.isPending || blocked} onClick={() => slot && book.mutate({ data: { blockId: slot.blockId } })}>{text.booking.confirm}</Button>
      </div>
    </div>
  )
}
