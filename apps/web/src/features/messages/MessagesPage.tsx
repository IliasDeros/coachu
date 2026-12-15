import { useQueryClient } from '@tanstack/react-query'
import { useListNotifications, useMarkNotificationRead } from '@/api/generated/endpoints/notifications/notifications'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useMe } from '@/app/MeContext'
import { text } from '@/messages/strings'
import { formatDate, formatTime } from '@/time/format'

export function MessagesPage() {
  const me = useMe()
  const queryClient = useQueryClient()
  const { data } = useListNotifications()
  const mark = useMarkNotificationRead({ mutation: { onSuccess: () => queryClient.invalidateQueries() } })
  return (
    <div className="space-y-3">
      {data?.items.length === 0 && <p className="text-muted-foreground">{text.messages.none}</p>}
      {data?.items.map((n) => {
        const p = n.payload as { coachName: string; startsAt: string; code: string; cancelledBy?: 'student' | 'coach' }
        const verb = n.type === 'SESSION_BOOKED' ? 'booked' : p.cancelledBy === 'coach' ? 'cancelled by your coach' : 'cancelled'
        return (
          <Card key={n.id} className={n.readAt ? '' : 'border-primary'}>
            <CardContent className="flex items-center justify-between gap-3 pt-4">
              <p className={n.readAt ? 'text-muted-foreground' : 'font-semibold'}>
                Session {verb} with {p.coachName} on {formatDate(p.startsAt, me.timezone)} at {formatTime(p.startsAt, me.timezone)} (code {p.code})
              </p>
              {n.readAt ? <Badge>Read</Badge> : <Button size="sm" variant="outline" onClick={() => mark.mutate({ id: n.id })}>{text.messages.markRead}</Button>}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
