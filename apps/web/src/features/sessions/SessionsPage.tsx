import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useCancelBooking, useListMyBookings } from '@/api/generated/endpoints/scheduling/scheduling'
import type { ListMyBookings200Item } from '@/api/generated/model'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMe } from '@/app/MeContext'
import { messageForError } from '@/messages/errors'
import { text } from '@/messages/strings'
import { formatDateTime, formatTime } from '@/time/format'

function SessionCard({ b, onCancel }: { b: ListMyBookings200Item; onCancel: (b: ListMyBookings200Item) => void }) {
  const me = useMe()
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{b.coach.name}</CardTitle>
        <Badge tone={b.status === 'BOOKED' ? 'good' : 'neutral'}>{b.status === 'BOOKED' ? text.sessions.confirmed : text.sessions.cancelledStatus}</Badge>
      </CardHeader>
      <CardContent className="flex items-end justify-between text-sm">
        <dl className="grid grid-cols-[6rem_1fr] gap-y-1">
          <dt className="text-muted-foreground">Date</dt><dd>{formatDateTime(b.startsAt, me.timezone)}</dd>
          <dt className="text-muted-foreground">Ends at</dt><dd>{formatTime(b.endsAt, me.timezone)}</dd>
          <dt className="text-muted-foreground">Booking code</dt><dd className="font-mono">{b.code}</dd>
        </dl>
        {b.status === 'BOOKED' && new Date(b.startsAt) > new Date() && (
          <Button variant="outline" size="sm" onClick={() => onCancel(b)}>{text.sessions.cancel}</Button>
        )}
      </CardContent>
    </Card>
  )
}

export function SessionsPage() {
  const me = useMe()
  const [scope, setScope] = useState<'upcoming' | 'all'>('upcoming')
  const [target, setTarget] = useState<ListMyBookings200Item | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { data } = useListMyBookings({ scope })
  const cancel = useCancelBooking({
    mutation: {
      onSuccess: () => {
        toast.success(text.sessions.cancelled)
        setTarget(null)
        void queryClient.invalidateQueries()
      },
      onError: (err) => setCancelError(messageForError(err)),
    },
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Tabs value={scope} onValueChange={(v) => setScope(v as 'upcoming' | 'all')}>
          <TabsList>
            <TabsTrigger value="upcoming">{text.sessions.upcoming}</TabsTrigger>
            <TabsTrigger value="all">{text.sessions.all}</TabsTrigger>
          </TabsList>
        </Tabs>
        {me.studentStatus !== 'SUSPENDED' && <Button asChild><Link to="/book">{text.sessions.bookMore}</Link></Button>}
      </div>
      {me.studentStatus === 'SUSPENDED' && <Alert tone="warn">{text.booking.suspendedBanner}</Alert>}
      {data?.length === 0 && <p className="text-muted-foreground">{text.sessions.none}</p>}
      <div className="space-y-3">{data?.map((b) => <SessionCard key={b.id} b={b} onCancel={(x) => { setCancelError(null); setTarget(x) }} />)}</div>
      <AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>{text.sessions.cancelTitle}</AlertDialogTitle>
          <AlertDialogDescription>{text.sessions.cancelBody}</AlertDialogDescription>
          {cancelError && <Alert tone="error" className="mt-3">{cancelError}</Alert>}
          <div className="mt-4 flex justify-end gap-2">
            <AlertDialogCancel>{text.sessions.keep}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); if (target) cancel.mutate({ id: target.id }) }}>{text.sessions.cancel}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
