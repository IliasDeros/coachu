import * as React from 'react'
import { cn } from '@/lib/utils'

export function Badge({ className, tone = 'neutral', ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'good' | 'bad' | 'brand' }) {
  const tones = { neutral: 'bg-muted text-neutral-700', good: 'bg-green-100 text-green-800', bad: 'bg-red-100 text-red-800', brand: 'bg-primary text-white' }
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', tones[tone], className)} {...p} />
}
