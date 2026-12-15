export type Role = 'coach' | 'student' | 'enrollment_admin'
export type StudentStatus = 'ACTIVE' | 'SUSPENDED'

export interface UserRecord {
  id: string
  email: string
  name: string
  role: Role
  timezone: string
  timezoneConfirmed: boolean
  clerkUserId: string | null
  studentStatus: StudentStatus | null
}

export interface StudentRecord {
  id: string
  name: string
  email: string
  status: StudentStatus
  timezone: string
}

export function isValidTimezone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone })
    return zone.includes('/') || zone === 'UTC'
  } catch {
    return false
  }
}
