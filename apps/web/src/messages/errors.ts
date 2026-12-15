import { strings } from './strings'

export function messageForError(error: unknown): string {
  const e = error as { code?: string; detail?: string } | null
  const known = e?.code ? (strings.errors as Record<string, string>)[e.code] : undefined
  if (known && e?.code !== 'generic') return known
  return e?.detail ? `${strings.errors.generic} ${e.detail}` : strings.errors.generic
}
