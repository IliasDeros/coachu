import { useState } from 'react'
import { TZDate } from '@date-fns/tz'
import { toast } from 'sonner'
import { useCreateBlocks } from '@/api/generated/endpoints/scheduling/scheduling'
import { CreateBlocksBodyBlocksItemDurationMinutes as Durations } from '@/api/generated/model'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { messageForError } from '@/messages/errors'
import { text2 } from '@/messages/strings'

const DURATIONS = Object.values(Durations)

export function BlockDialog({ open, onClose, dateKey, startHHmm, zone, onDone }: { open: boolean; onClose: () => void; dateKey: string; startHHmm: string; zone: string; onDone: () => void }) {
  const [start, setStart] = useState(startHHmm)
  const [duration, setDuration] = useState<30 | 60>(60)
  const [error, setError] = useState<string | null>(null)
  const create = useCreateBlocks({
    mutation: {
      onSuccess: () => { toast.success(text2.availability.created); onDone(); onClose() },
      onError: (e) => setError(messageForError(e)),
    },
  })
  const submit = () => {
    const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number]
    const [h, min] = start.split(':').map(Number) as [number, number]
    const startsAt = new Date(new TZDate(y, m - 1, d, h, min, 0, zone).getTime()).toISOString()
    setError(null)
    create.mutate({ data: { blocks: [{ startsAt, durationMinutes: duration }] } })
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} key={startHHmm}>
      <DialogContent>
        <DialogTitle>{text2.availability.addTitle}</DialogTitle>
        <div className="mt-4 space-y-3">
          <div className="space-y-1"><Label htmlFor="start">{text2.availability.start} ({zone})</Label><Input id="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div className="space-y-1">
            <Label htmlFor="dur">{text2.availability.duration}</Label>
            <Select id="dur" value={duration} onChange={(e) => setDuration(Number(e.target.value) as 30 | 60)} className="w-full">
              {DURATIONS.map((n) => <option key={n} value={n}>{n} min</option>)}
            </Select>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={create.isPending} onClick={submit}>{text2.availability.add}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
