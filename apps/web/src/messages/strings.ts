// All UI strings live here (English only; translations are out of scope).
export const strings = {
  brand: 'coachU',
  nav: { book: 'Book', sessions: 'My sessions', messages: 'Messages', availability: 'Availability', students: 'Students' },
  devMode: 'Dev mode',
  switchUser: 'Switch user',
  signOut: 'Sign out',
  notRegistered: "Your email isn't registered with coachU. Contact the enrollment team.",
  pickSeededUser: 'Pick a seeded user',
  loading: 'Loading…',
  errors: {
    SLOT_TAKEN: 'Someone just booked that time. Pick another.',
    STUDENT_SUSPENDED: "Your access is suspended, so you can't book new sessions. Contact the enrollment team.",
    SESSION_CAP_REACHED: 'You already have 3 upcoming sessions. Cancel one to book another.',
    SESSION_OVERLAP: 'You already have a session at that time. Cancel it first or pick another time.',
    CANCELLATION_WINDOW_CLOSED: 'Please call your coach at the number on file.',
    BLOCK_OVERLAP: 'That overlaps with another availability block.',
    BLOCK_HAS_BOOKING: "This block has a booking and can't be deleted.",
    SLOT_IN_PAST: 'That time has already started. Pick another.',
    SESSION_STARTED: 'This session has already started.',
    generic: 'Something went wrong.',
  },
} as const

export const text = {
  booking: {
    stepTime: 'Time', stepConfirm: 'Confirm', yourTime: 'Your time', pickCoach: 'Pick a coach', startTimes: 'Available start times',
    legend: 'Available', noSlots: 'No open times this month.', pickDay: 'Pick a day to see start times.', summary: 'Summary',
    confirm: 'Confirm booking', back: 'Back', gone: 'This time is no longer available.', backToTimes: 'Back to times',
    booked: 'Session booked', suspendedBanner: 'Your access is suspended. You can see and cancel your sessions, but not book new ones.',
  },
  sessions: {
    upcoming: 'Upcoming', all: 'All', none: 'No sessions yet.', cancel: 'Cancel', cancelTitle: 'Cancel this session?',
    cancelBody: 'The time opens up for other students.', keep: 'Keep it', cancelled: 'Session cancelled', bookMore: 'Book more',
    confirmed: 'Confirmed', cancelledStatus: 'Cancelled',
  },
  messages: { none: 'No messages.', markRead: 'Mark read' },
}

export const text2 = {
  availability: {
    today: 'Today', addRecurring: 'Add recurring availability', add: 'Add block', addTitle: 'Add availability', start: 'Start time', duration: 'Duration',
    delete: 'Delete block', free: 'Open', booked: 'Booked', recurringTitle: 'Recurring availability', weekdays: 'Weekdays', from: 'From', to: 'To',
    weeks: 'Number of weeks', publish: 'Publish', created: 'Availability published', deleted: 'Block deleted', cancelSession: 'Cancel session', cancelSessionTitle: 'Cancel this session?',
    cancelSessionBody: 'The student is notified and this time is removed from your availability.', keep: 'Keep it', sessionCancelled: 'Session cancelled', cannotDelete: "This block has a booking and can't be deleted.",
  },
  students: {
    register: 'Register student', name: 'Name', email: 'Email', zone: 'Time zone (optional)', status: 'Status', suspend: 'Suspend', reactivate: 'Reactivate',
    emailNote: 'The email must be the one the student signs in with.', registered: 'Student registered',
  },
}
