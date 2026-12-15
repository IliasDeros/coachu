import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { actorOf, requireRole } from '../../../../platform/auth/guards'
import type { createEnrollmentUseCases, EnrollmentPort } from '../../application/useCases'
import { problemResponses } from '../../../../platform/errors'
import { coachSchema, meSchema, studentSchema } from './schemas'

export function enrollmentRoutes(app: FastifyInstance, uc: ReturnType<typeof createEnrollmentUseCases>, port: EnrollmentPort) {
  const r = app.withTypeProvider<ZodTypeProvider>()
  const tags = ['Enrollment']

  r.get('/me', { schema: { tags, summary: 'Current user', operationId: 'getMe', response: { 200: meSchema, ...problemResponses } } }, async (req) => {
    const me = await uc.getMe(actorOf(req).userId)
    return { ...me }
  })

  r.patch(
    '/me',
    { schema: { tags, summary: 'Update my time zone', operationId: 'updateMe', body: z.object({ timezone: z.string().min(1) }), response: { 200: meSchema, ...problemResponses } } },
    async (req) => {
      const { userId } = actorOf(req)
      await uc.updateTimezone(userId, req.body.timezone)
      return uc.getMe(userId)
    },
  )

  r.get(
    '/coaches',
    { preHandler: requireRole('student'), schema: { tags, summary: 'List coaches', operationId: 'listCoaches', response: { 200: z.array(coachSchema), ...problemResponses } } },
    () => port.listCoaches(),
  )

  r.get(
    '/students',
    { preHandler: requireRole('enrollment_admin'), schema: { tags, summary: 'List students', operationId: 'listStudents', response: { 200: z.array(studentSchema), ...problemResponses } } },
    () => uc.listStudents(),
  )

  r.post(
    '/students',
    {
      preHandler: requireRole('enrollment_admin'),
      schema: {
        tags, summary: 'Register a student', operationId: 'registerStudent',
        body: z.object({ name: z.string().min(1).max(120), email: z.email(), timezone: z.string().optional() }),
        response: { 201: studentSchema, ...problemResponses },
      },
    },
    async (req, reply) => reply.status(201).send(await uc.registerStudent(req.body)),
  )

  const idParams = z.object({ id: z.uuid() })
  r.post(
    '/students/:id/suspend',
    { preHandler: requireRole('enrollment_admin'), schema: { tags, summary: 'Suspend a student', operationId: 'suspendStudent', params: idParams, response: { 200: studentSchema, ...problemResponses } } },
    (req) => uc.suspend(req.params.id),
  )
  r.post(
    '/students/:id/reactivate',
    { preHandler: requireRole('enrollment_admin'), schema: { tags, summary: 'Reactivate a student', operationId: 'reactivateStudent', params: idParams, response: { 200: studentSchema, ...problemResponses } } },
    (req) => uc.reactivate(req.params.id),
  )
}
