import { useListCoaches } from '@/api/generated/endpoints/enrollment/enrollment'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { text } from '@/messages/strings'
import { cityOf } from '@/time/zone'

interface Props {
  selectedId?: string
  onSelect: (coachId: string) => void
}

export function CoachList({ selectedId, onSelect }: Props) {
  const coaches = useListCoaches()
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">{text.booking.pickCoach}</h2>
      {coaches.data?.map((c) => (
        <button key={c.id} className="block w-full text-left" onClick={() => onSelect(c.id)}>
          <Card className={c.id === selectedId ? 'border-primary ring-2 ring-primary' : 'hover:bg-muted'}>
            <CardHeader className="pb-0"><CardTitle>{c.name}</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">{cityOf(c.timezone)} · {c.timezone}</CardContent>
          </Card>
        </button>
      ))}
    </div>
  )
}
