import type { AuthIdentity } from '../../../platform/auth/types'
import { DomainError } from '../../../platform/errors'
import { isValidTimezone, type StudentStatus, type UserRecord } from '../domain/student'
import type { EnrollmentRepository } from './ports'

export interface EnrollmentPort {
  canBook(studentId: string): Promise<{ allowed: true } | { allowed: false; reason: 'NOT_FOUND' | 'SUSPENDED' }>
  getCoach(coachId: string): Promise<{ id: string; name: string; timezone: string } | null>
  listCoaches(): Promise<{ id: string; name: string; timezone: string }[]>
  getNames(userIds: string[]): Promise<Map<string, string>>
}

export function createEnrollmentUseCases(repo: EnrollmentRepository) {
  const notRegistered = () => new DomainError('NOT_REGISTERED', "Your email isn't registered with coachU. Contact the enrollment team.")

  return {
    /** Clerk id -> user; otherwise link by verified email on first login. */
    async resolveActor(identity: AuthIdentity) {
      if (identity.externalId) {
        const linked = await repo.findUserByClerkId(identity.externalId)
        if (linked) return { userId: linked.id, role: linked.role }
      }
      let email: string
      try {
        email = (await identity.getVerifiedEmail()).toLowerCase()
      } catch {
        throw notRegistered()
      }
      const user = await repo.findUserByEmail(email)
      if (!user) throw notRegistered()
      if (identity.externalId) {
        if (user.clerkUserId && user.clerkUserId !== identity.externalId) throw notRegistered()
        if (!user.clerkUserId) await repo.linkClerkUser(user.id, identity.externalId)
      }
      return { userId: user.id, role: user.role }
    },

    async getMe(userId: string): Promise<UserRecord> {
      const user = await repo.findUserById(userId)
      if (!user) throw new DomainError('NOT_FOUND', 'User not found.')
      return user
    },

    async updateTimezone(userId: string, timezone: string) {
      if (!isValidTimezone(timezone)) throw new DomainError('VALIDATION_ERROR', 'Unknown time zone.')
      await repo.setTimezone(userId, timezone)
    },

    async registerStudent(input: { name: string; email: string; timezone?: string }) {
      const email = input.email.trim().toLowerCase()
      if (await repo.findUserByEmail(email)) throw new DomainError('EMAIL_TAKEN', 'A user with this email already exists.')
      const timezone = input.timezone ?? 'America/Toronto'
      if (!isValidTimezone(timezone)) throw new DomainError('VALIDATION_ERROR', 'Unknown time zone.')
      return repo.createStudent({ name: input.name.trim(), email, timezone })
    },

    async setStatus(studentId: string, status: StudentStatus) {
      const student = await repo.setStudentStatus(studentId, status) // idempotent
      if (!student) throw new DomainError('NOT_FOUND', 'Student not found.')
      return student
    },

    suspend(studentId: string) {
      return this.setStatus(studentId, 'SUSPENDED')
    },
    reactivate(studentId: string) {
      return this.setStatus(studentId, 'ACTIVE')
    },
    listStudents: () => repo.listStudents(),
  }
}

export function createEnrollmentPort(repo: EnrollmentRepository): EnrollmentPort {
  return {
    async canBook(studentId) {
      const user = await repo.findUserById(studentId)
      if (!user || user.role !== 'student' || !user.studentStatus) return { allowed: false, reason: 'NOT_FOUND' }
      if (user.studentStatus === 'SUSPENDED') return { allowed: false, reason: 'SUSPENDED' }
      return { allowed: true }
    },
    getCoach: (id) => repo.getCoach(id),
    listCoaches: () => repo.listCoaches(),
    getNames: (ids) => repo.getNames(ids),
  }
}
