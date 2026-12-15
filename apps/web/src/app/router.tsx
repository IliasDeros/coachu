import { createRootRouteWithContext, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { Toaster } from 'sonner'
import type { GetMe200 } from '@/api/generated/model'
import { BookingPage, type BookingSearch } from '@/features/booking/BookingPage'
import { ConfirmStep } from '@/features/booking/ConfirmStep'
import { SessionsPage } from '@/features/sessions/SessionsPage'
import { MessagesPage } from '@/features/messages/MessagesPage'
import { AvailabilityPage } from '@/features/availability/AvailabilityPage'
import { StudentsPage } from '@/features/students/StudentsPage'
import { Header } from './Header'
import { homeFor } from './MeContext'

interface RouterContext { me: GetMe200 }

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
      <Toaster richColors position="top-right" />
    </div>
  ),
})

const only = (role: GetMe200['role']) => ({ context }: { context: RouterContext }) => {
  if (context.me.role !== role) throw redirect({ to: homeFor(context.me.role) })
}

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', beforeLoad: ({ context }) => { throw redirect({ to: homeFor(context.me.role) }) } })
const bookRoute = createRoute({
  getParentRoute: () => rootRoute, path: '/book', beforeLoad: only('student'), component: BookingPage,
  validateSearch: (s: Record<string, unknown>): BookingSearch => ({
    coachId: typeof s.coachId === 'string' ? s.coachId : undefined,
    month: typeof s.month === 'string' ? s.month : undefined,
    date: typeof s.date === 'string' ? s.date : undefined,
  }),
})
const confirmRoute = createRoute({ getParentRoute: () => rootRoute, path: '/book/$coachId/$date/$time', beforeLoad: only('student'), component: ConfirmStep })
const sessionsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/sessions', beforeLoad: only('student'), component: SessionsPage })
const messagesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/messages', beforeLoad: only('student'), component: MessagesPage })
const availabilityRoute = createRoute({ getParentRoute: () => rootRoute, path: '/availability', beforeLoad: only('coach'), component: AvailabilityPage })
const studentsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/students', beforeLoad: only('enrollment_admin'), component: StudentsPage })

const routeTree = rootRoute.addChildren([indexRoute, bookRoute, confirmRoute, sessionsRoute, messagesRoute, availabilityRoute, studentsRoute])

export const router = createRouter({ routeTree, context: { me: undefined as unknown as GetMe200 } })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
