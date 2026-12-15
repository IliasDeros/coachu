import type { Role, StudentRecord, StudentStatus, UserRecord } from '../domain/student'

export interface EnrollmentRepository {
  findUserById(id: string): Promise<UserRecord | null>
  findUserByClerkId(clerkUserId: string): Promise<UserRecord | null>
  findUserByEmail(email: string): Promise<UserRecord | null>
  linkClerkUser(userId: string, clerkUserId: string): Promise<void>
  createStudent(input: { name: string; email: string; timezone: string }): Promise<StudentRecord>
  setStudentStatus(studentId: string, status: StudentStatus): Promise<StudentRecord | null>
  listStudents(): Promise<StudentRecord[]>
  setTimezone(userId: string, timezone: string): Promise<void>
  listCoaches(): Promise<{ id: string; name: string; timezone: string }[]>
  getCoach(id: string): Promise<{ id: string; name: string; timezone: string } | null>
  getNames(ids: string[]): Promise<Map<string, string>>
}

export type { Role }
