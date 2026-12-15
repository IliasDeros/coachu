import * as React from 'react'
import { cn } from '@/lib/utils'

export function Alert({ className, tone = 'info', ...p }: React.HTMLAttributes<HTMLDivElement> & { tone?: 'info' | 'error' | 'warn' }) {
  const tones = { info: 'bg-available/50 border-available', error: 'bg-red-50 border-red-200 text-red-900', warn: 'bg-amber-50 border-amber-200 text-amber-900' }
  return <div role="alert" className={cn('rounded-md border px-3 py-2 text-sm', tones[tone], className)} {...p} />
}
