import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod'
import { z } from 'zod'

export const ERROR_STATUS = {
  UNAUTHENTICATED: 401,
  NOT_REGISTERED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  SLOT_TAKEN: 409,
  SLOT_IN_PAST: 409,
  STUDENT_SUSPENDED: 403,
  SESSION_CAP_REACHED: 409,
  SESSION_OVERLAP: 409,
  CANCELLATION_WINDOW_CLOSED: 409,
  ALREADY_CANCELLED: 409,
  BLOCK_OVERLAP: 409,
  BLOCK_IN_PAST: 422,
  BLOCK_BEYOND_HORIZON: 422,
  BLOCK_HAS_BOOKING: 409,
  SESSION_STARTED: 409,
  EMAIL_TAKEN: 409,
} as const

export type ErrorCode = keyof typeof ERROR_STATUS

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'DomainError'
  }
}

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string(),
  code: z.string(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
})
export type Problem = z.infer<typeof problemSchema>

/** Error response schemas shared by every route. */
export const problemResponses = {
  400: problemSchema, 401: problemSchema, 403: problemSchema, 404: problemSchema, 409: problemSchema, 422: problemSchema,
}

const title = (code: string) => {
  const t = code.toLowerCase().replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function problem(code: string, status: number, detail: string, errors?: Problem['errors']): Problem {
  return { type: `https://coachu.local/problems/${code}`, title: title(code), status, detail, code, ...(errors ? { errors } : {}) }
}

export function errorHandler(err: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) {
  let body: Problem
  if (err instanceof DomainError) {
    body = problem(err.code, ERROR_STATUS[err.code], err.message)
  } else if (hasZodFastifySchemaValidationErrors(err)) {
    const errors = err.validation.map((v) => ({
      path: String(v.instancePath ?? '').replace(/^\//, '').replace(/\//g, '.'),
      message: v.message ?? 'Invalid value',
    }))
    body = problem('VALIDATION_ERROR', 400, 'The request is not valid.', errors)
  } else if ('statusCode' in err && typeof err.statusCode === 'number' && err.statusCode < 500) {
    const code = err.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR'
    body = problem(code, err.statusCode, err.message)
  } else {
    req.log.error({ err }, 'unhandled error')
    body = problem('INTERNAL_ERROR', 500, 'Something went wrong.')
  }
  return reply.status(body.status).type('application/problem+json').send(body)
}

/** Postgres/Prisma error helpers: Prisma wraps driver errors differently by version, so inspect everything. */
export function errorText(err: unknown): string {
  const seen = new Set<unknown>()
  const parts: string[] = []
  const walk = (e: unknown, depth: number) => {
    if (e == null || depth > 5 || seen.has(e)) return
    seen.add(e)
    if (typeof e === 'string') return void parts.push(e)
    if (typeof e !== 'object') return
    const o = e as Record<string, unknown>
    if (typeof o.message === 'string') parts.push(o.message)
    for (const k of ['code', 'constraint', 'target', 'modelName']) if (typeof o[k] === 'string') parts.push(`${k}=${o[k]}`)
    if (Array.isArray(o.target)) parts.push(`target=${o.target.join(',')}`)
    for (const k of ['meta', 'cause', 'driverAdapterError', 'originalCode', 'originalMessage']) walk(o[k], depth + 1)
  }
  walk(err, 0)
  return parts.join(' | ')
}

export const isExclusionViolation = (err: unknown) => /23P01|availability_no_overlap|exclusion constraint/i.test(errorText(err))
export const isUniqueViolation = (err: unknown) => /P2002|23505|unique constraint/i.test(errorText(err))
export const isBookingCodeCollision = (err: unknown) => isUniqueViolation(err) && /Booking_code_key|target=code|\(code\)/i.test(errorText(err))
