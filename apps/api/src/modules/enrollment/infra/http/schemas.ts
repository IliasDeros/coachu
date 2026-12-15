import { z } from 'zod'
import { problemSchema } from '../../../../platform/errors'

export const roleSchema = z.enum(['coach', 'student', 'enrollment_admin'])
export const meSchema = z.object({
  id: z.uuid(), email: z.string(), name: z.string(), role: roleSchema,
  timezone: z.string(), timezoneConfirmed: z.boolean(),
  studentStatus: z.enum(['ACTIVE', 'SUSPENDED']).nullable(),
})
export const coachSchema = z.object({ id: z.uuid(), name: z.string(), timezone: z.string() })
export const studentSchema = z.object({
  id: z.uuid(), name: z.string(), email: z.string(), status: z.enum(['ACTIVE', 'SUSPENDED']), timezone: z.string(),
})
export const problemResponses = {
  400: problemSchema, 401: problemSchema, 403: problemSchema, 404: problemSchema, 409: problemSchema,
}
