import type { Db } from '../../../platform/db'
import type { Role as PrismaRole, StudentStatus as PrismaStatus } from '../../../generated/prisma/client'
import type { Role, StudentRecord, UserRecord } from '../domain/student'
import type { EnrollmentRepository } from '../application/ports'

const roleOut = (r: PrismaRole): Role => r.toLowerCase() as Role

type UserRow = {
  id: string; email: string; name: string; role: PrismaRole; timezone: string
  timezoneConfirmed: boolean; clerkUserId: string | null; student: { status: PrismaStatus } | null
}
const toUser = (u: UserRow): UserRecord => ({
  id: u.id, email: u.email, name: u.name, role: roleOut(u.role), timezone: u.timezone,
  timezoneConfirmed: u.timezoneConfirmed, clerkUserId: u.clerkUserId, studentStatus: u.student?.status ?? null,
})
type StudentRow = { userId: string; status: PrismaStatus; user: { name: string; email: string; timezone: string } }
const toStudent = (s: StudentRow): StudentRecord => ({ id: s.userId, name: s.user.name, email: s.user.email, status: s.status, timezone: s.user.timezone })

export class PrismaEnrollmentRepository implements EnrollmentRepository {
  constructor(private db: Db) {}

  async findUserById(id: string) {
    const u = await this.db.user.findUnique({ where: { id }, include: { student: true } })
    return u ? toUser(u) : null
  }
  async findUserByClerkId(clerkUserId: string) {
    const u = await this.db.user.findUnique({ where: { clerkUserId }, include: { student: true } })
    return u ? toUser(u) : null
  }
  async findUserByEmail(email: string) {
    const u = await this.db.user.findUnique({ where: { email }, include: { student: true } })
    return u ? toUser(u) : null
  }
  async linkClerkUser(userId: string, clerkUserId: string) {
    await this.db.user.update({ where: { id: userId }, data: { clerkUserId } })
  }
  async createStudent(input: { name: string; email: string; timezone: string }) {
    const user = await this.db.user.create({
      data: { ...input, role: 'STUDENT', student: { create: {} } },
      include: { student: true },
    })
    return { id: user.id, name: user.name, email: user.email, status: user.student!.status, timezone: user.timezone }
  }
  async setStudentStatus(studentId: string, status: PrismaStatus) {
    const existing = await this.db.student.findUnique({ where: { userId: studentId } })
    if (!existing) return null
    return toStudent(await this.db.student.update({ where: { userId: studentId }, data: { status }, include: { user: true } }))
  }
  async listStudents() {
    const rows = await this.db.student.findMany({ include: { user: true }, orderBy: { user: { name: 'asc' } } })
    return rows.map(toStudent)
  }
  async setTimezone(userId: string, timezone: string) {
    await this.db.user.update({ where: { id: userId }, data: { timezone, timezoneConfirmed: true } })
  }
  async listCoaches() {
    const rows = await this.db.coach.findMany({ include: { user: true }, orderBy: { user: { name: 'asc' } } })
    return rows.map((c) => ({ id: c.userId, name: c.user.name, timezone: c.user.timezone }))
  }
  async getCoach(id: string) {
    const c = await this.db.coach.findUnique({ where: { userId: id }, include: { user: true } })
    return c ? { id: c.userId, name: c.user.name, timezone: c.user.timezone } : null
  }
  async getNames(ids: string[]) {
    const rows = await this.db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
    return new Map(rows.map((r) => [r.id, r.name]))
  }
}
