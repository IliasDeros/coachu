import { cn } from '@/lib/utils'
import { text } from '@/messages/strings'

export function Stepper({ step }: { step: 'time' | 'confirm' }) {
  const items = [['time', text.booking.stepTime], ['confirm', text.booking.stepConfirm]] as const
  return (
    <ol className="flex overflow-hidden rounded-md text-sm font-medium">
      {items.map(([key, label], i) => (
        <li key={key} className={cn('flex-1 px-4 py-2', step === key ? 'bg-primary text-white' : 'bg-muted text-muted-foreground')}>
          {i + 1}. {label}
        </li>
      ))}
    </ol>
  )
}
