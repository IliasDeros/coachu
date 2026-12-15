// Orval mutator: base /api/v1, bearer token, problem+json -> ApiError.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public detail: string,
  ) {
    super(detail)
    this.name = 'ApiError'
  }
}

let tokenGetter: () => Promise<string | null> = async () => null
export const setTokenGetter = (fn: () => Promise<string | null>) => {
  tokenGetter = fn
}

/** Orval (fetch client) calls this with the full path and RequestInit; success returns the body directly. */
export async function customFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await tokenGetter()
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(url, { ...options, headers })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.detail ?? res.statusText)
  return body as T
}

export type ErrorType<E> = ApiError | E
