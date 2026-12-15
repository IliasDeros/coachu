import { useRef } from 'react'
import type { ListMyBlocks200Item } from '@/api/generated/model'
import { cn } from '@/lib/utils'
import { formatTime } from '@/time/format'

export const GRID_START = 6
export const GRID_END = 22
export const PX_PER_HOUR = 64

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}
const top = (min: number) => ((min - GRID_START * 60) / 60) * PX_PER_HOUR

interface Props {
  blocks: ListMyBlocks200Item[]
  zone: string
  isToday: boolean
  nowMinutes: number
  selectedId: string | null
  onSelect: (b: ListMyBlocks200Item) => void
  onEmptyClick: (startHHmm: string) => void
}

export function DayGrid({ blocks, zone, isToday, nowMinutes, selectedId, onSelect, onEmptyClick }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const hours = Array.from({ length: GRID_END - GRID_START }, (_, i) => GRID_START + i)
  return (
    <div className="flex">
      <div className="w-14 shrink-0 text-xs text-muted-foreground">
        {hours.map((h) => <div key={h} style={{ height: PX_PER_HOUR }} className="pr-2 text-right">{String(h).padStart(2, '0')}:00</div>)}
      </div>
      <div
        ref={ref}
        className="relative flex-1 cursor-pointer border-l border-border"
        style={{ height: (GRID_END - GRID_START) * PX_PER_HOUR }}
        onClick={(e) => {
          const y = e.clientY - ref.current!.getBoundingClientRect().top
          const min = Math.floor(((y / PX_PER_HOUR) * 60 + GRID_START * 60) / 30) * 30
          onEmptyClick(`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`)
        }}
      >
        {hours.map((h, i) => <div key={h} className="absolute inset-x-0 border-t border-border" style={{ top: i * PX_PER_HOUR }} />)}
        {isToday && nowMinutes >= GRID_START * 60 && nowMinutes <= GRID_END * 60 && (
          <div className="absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: top(nowMinutes) }} />
        )}
        {blocks.map((b) => {
          const s = minutesOf(formatTime(b.startsAt, zone))
          const e = minutesOf(formatTime(b.endsAt, zone)) || 24 * 60
          return (
            <button
              key={b.id}
              onClick={(ev) => { ev.stopPropagation(); onSelect(b) }}
              className={cn(
                'absolute inset-x-1 overflow-hidden rounded px-2 text-left text-xs',
                b.booking ? 'bg-primary text-white' : 'bg-available text-available-foreground',
                selectedId === b.id && 'ring-2 ring-primary ring-offset-1',
              )}
              style={{ top: top(s), height: Math.max(((e - s) / 60) * PX_PER_HOUR - 2, 16) }}
            >
              {formatTime(b.startsAt, zone)}–{formatTime(b.endsAt, zone)}
              {b.booking && <span className="ml-2 font-semibold">{b.booking.studentName} · {b.booking.code}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
