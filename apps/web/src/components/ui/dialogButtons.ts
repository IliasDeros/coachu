import { cn } from '@/lib/utils'

const base = 'inline-flex h-9 items-center justify-center rounded-md px-4 text-sm font-medium'
export const buttonVariantsFor = (v: 'outline' | 'destructive') =>
  cn(base, v === 'outline' ? 'border border-border bg-white hover:bg-muted' : 'bg-destructive text-white hover:bg-destructive/90')
