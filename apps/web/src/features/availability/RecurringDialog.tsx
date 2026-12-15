import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { createBlocks } from '@/api/generated/endpoints/scheduling/scheduling'
import { CreateBlocksBodyBlocksItemDurationMinutes as Durations } from '@/api/generated/model'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { messageForError } from '@/messages/errors'
import { text2 } from '@/messages/strings'
import { expandRecurring } from '@/time/expandRecurring'
import { HORIZON_WEEKS } from '@/time/ranges'

const DAYS = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 7]] as const
const DURATIONS = Object.values(Durations)

export function RecurringDialog({ open, onClose, startDate, zone, onDone }: { open: boolean; onClose: () => void; startDate: string; zone: string; onDone: () => void }) {
  const [weekdays, setWeekdays] = useState<(1 | 2 | 3 | 4 | 5 | 6 | 7)[]>([1, 2, 3, 4, 5])
  const [from, setFrom] = useState('09:00')
  const [to, setTo] = useState('12:00')
  const [duration, setDuration] = useState<30 | 60>(60)
  const [weeks, setWeeks] = useState(2)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const preview = useMemo(
    () => expandRecurring({ zone, startDate, weeks, weekdays, windowStart: from, windowEnd: to, durationMinutes: duration, now: new Date(), horizonWeeks: HORIZON_WEEKS }),
    [zone, startDate, weeks, weekdays, from, to, duration],
  )
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      for (let i = 0; i < preview.blocks.length; i += 200) await createBlocks({ blocks: preview.blocks.slice(i, i + 200) })
      toast.success(text2.availability.created)
      onDone()
      onClose()
    } catch (e) {
      setError(messageForError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{text2.availability.recurringTitle}</DialogTitle>
        <div className="mt-4 space-y-3">
          <fieldset className="space-y-1">
            <Label>{text2.availability.weekdays} (from {startDate}, {zone})</Label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(([label, n]) => (
                <label key={n} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={weekdays.includes(n)} onChange={(e) => setWeekdays(e.target.checked ? [...weekdays, n] : weekdays.filter((x) => x !== n))} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label htmlFor="from">{text2.availability.from}</Label><Input id="from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="to">{text2.availability.to}</Label><Input id="to" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            <div className="space-y-1">
              <Label htmlFor="rdur">{text2.availability.duration}</Label>
              <Select id="rdur" className="w-full" value={duration} onChange={(e) => setDuration(Number(e.target.value) as 30 | 60)}>
                {DURATIONS.map((n) => <option key={n} value={n}>{n} min</option>)}
              </Select>
            </div>
            <div className="space-y-1"><Label htmlFor="weeks">{text2.availability.weeks}</Label><Input id="weeks" type="number" min={1} max={8} value={weeks} onChange={(e) => setWeeks(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} /></div>
          </div>
          <p className="text-sm font-medium" data-testid="preview">{preview.blocks.length} blocks, {preview.skipped} skipped</p>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button disabled={busy || preview.blocks.length === 0} onClick={submit}>{text2.availability.publish}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
