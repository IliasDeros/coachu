import { strings } from './strings'

/** The API problem `code` of a failed request, if any. */
export function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : undefined
}

export function messageForError(error: unknown): string {
  const code = errorCode(error)
  const known = code ? (strings.errors as Record<string, string>)[code] : undefined
  if (known && code !== 'generic') return known
  const detail = (error as { detail?: string } | null)?.detail
  return detail ? `${strings.errors.generic} ${detail}` : strings.errors.generic
}
