import { useMemo, useState } from 'react'
import { addDays, format } from 'date-fns'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useCoachCancelBooking, useDeleteBlock, useListMyBlocks } from '@/api/generated/endpoints/scheduling/scheduling'
import type { ListMyBlocks200Item } from '@/api/generated/model'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/app/MeContext'
import { messageForError } from '@/messages/errors'
import { text2 } from '@/messages/strings'
import { formatLongDay, formatTime } from '@/time/format'
import { dayKey, dayRangeUtc } from '@/time/ranges'
import { BlockDialog } from './BlockDialog'
import { DayGrid } from './DayGrid'
import { RecurringDialog } from './RecurringDialog'

const shift = (key: string, days: number) => format(addDays(new Date(`${key}T12:00:00`), days), 'yyyy-MM-dd')

export function AvailabilityPage() {
  const me = useMe()
  const queryClient = useQueryClient()
  const todayKey = dayKey(new Date().toISOString(), me.timezone)
  const [day, setDay] = useState(todayKey)
  const [selected, setSelected] = useState<ListMyBlocks200Item | null>(null)
  const [newStart, setNewStart] = useState<string | null>(null)
  const [recurring, setRecurring] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const range = useMemo(() => dayRangeUtc(day, me.timezone), [day, me.timezone])
  const blocks = useListMyBlocks(range)
  const refresh = () => queryClient.invalidateQueries()
  const del = useDeleteBlock({
    mutation: {
      onSuccess: () => { toast.success(text2.availability.deleted); setSelected(null); setMessage(null); void refresh() },
      onError: (e) => setMessage(messageForError(e)),
    },
  })
  const [confirmCancel, setConfirmCancel] = useState(false)
  const cancel = useCoachCancelBooking({
    mutation: {
      onSuccess: () => { toast.success(text2.availability.sessionCancelled); setConfirmCancel(false); setSelected(null); setMessage(null); void refresh() },
      onError: (e) => { setConfirmCancel(false); setMessage(messageForError(e)) },
    },
  })
  const [nowH, nowM] = formatTime(new Date().toISOString(), me.timezone).split(':').map(Number) as [number, number]
  const nowMin = nowH * 60 + nowM

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setDay(shift(day, -1))}>←</Button>
        <Button variant="outline" size="sm" onClick={() => setDay(todayKey)}>{text2.availability.today}</Button>
        <Button variant="outline" size="sm" onClick={() => setDay(shift(day, 1))}>→</Button>
        <h2 className="ml-2 text-lg font-semibold">{formatLongDay(range.from, me.timezone)}</h2>
        <Button className="ml-auto" onClick={() => setRecurring(true)}>{text2.availability.addRecurring}</Button>
      </div>
      {selected && (
        <Alert tone={selected.booking ? 'warn' : 'info'} className="flex items-center justify-between gap-3">
          <span>
            {selected.booking ? `${text2.availability.booked}: ${selected.booking.studentName} (${selected.booking.code}).` : text2.availability.free}
          </span>
          {selected.booking && <Button size="sm" variant="destructive" onClick={() => setConfirmCancel(true)}>{text2.availability.cancelSession}</Button>}
          {!selected.booking && <Button size="sm" variant="destructive" onClick={() => del.mutate({ blockId: selected.id })}>{text2.availability.delete}</Button>}
        </Alert>
      )}
      {confirmCancel && selected?.booking && (
        <Dialog open onOpenChange={(o) => !o && setConfirmCancel(false)}>
          <DialogContent>
            <DialogTitle>{text2.availability.cancelSessionTitle}</DialogTitle>
            <p className="text-sm">{selected.booking.studentName} ({selected.booking.code}), {formatTime(selected.startsAt, me.timezone)}. {text2.availability.cancelSessionBody}</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>{text2.availability.keep}</Button>
              <Button variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate({ id: selected.booking!.id })}>{text2.availability.cancelSession}</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {message && <Alert tone="error">{message}</Alert>}
      <DayGrid
        blocks={blocks.data ?? []}
        zone={me.timezone}
        isToday={day === todayKey}
        nowMinutes={nowMin}
        selectedId={selected?.id ?? null}
        onSelect={(b) => { setSelected(b); setMessage(null) }}
        onEmptyClick={(hhmm) => { setSelected(null); setNewStart(hhmm) }}
      />
      {newStart && <BlockDialog open onClose={() => setNewStart(null)} dateKey={day} startHHmm={newStart} zone={me.timezone} onDone={refresh} />}
      {recurring && <RecurringDialog open onClose={() => setRecurring(false)} startDate={day} zone={me.timezone} onDone={refresh} />}
    </div>
  )
}
