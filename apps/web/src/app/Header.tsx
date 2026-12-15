import { Link } from '@tanstack/react-router'
import logo from '@/assets/coachu_logo.png'
import { UserButton } from '@clerk/react'
import { useQueryClient } from '@tanstack/react-query'
import { useListNotifications } from '@/api/generated/endpoints/notifications/notifications'
import { useUpdateMe } from '@/api/generated/endpoints/enrollment/enrollment'
import { getGetMeQueryKey } from '@/api/generated/endpoints/enrollment/enrollment'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { AUTH_MODE, useAuthCtx } from '@/auth/AuthContext'
import { strings } from '@/messages/strings'
import { allZones } from '@/time/zone'
import { useMe } from './MeContext'

function UnreadBadge() {
  const { data } = useListNotifications({ unread: 'true' }, { query: { refetchInterval: 30_000 } })
  const n = data?.unreadCount ?? 0
  return n > 0 ? <Badge tone="brand" aria-label={`${n} unread`}>{n}</Badge> : null
}

function ZoneSelect() {
  const me = useMe()
  const queryClient = useQueryClient()
  const update = useUpdateMe({ mutation: { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }) } })
  const zones = allZones()
  return (
    <Select aria-label="Time zone" value={me.timezone} onChange={(e) => update.mutate({ data: { timezone: e.target.value } })} className="max-w-48">
      {(zones.includes(me.timezone) ? zones : [me.timezone, ...zones]).map((z) => (
        <option key={z} value={z}>{z}</option>
      ))}
    </Select>
  )
}

export function Header() {
  const me = useMe()
  const { signOut } = useAuthCtx()
  const link = 'rounded px-3 py-1 text-sm hover:bg-white/15'
  const active = { className: 'bg-white/20' }
  return (
    <header className="bg-primary text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-2">
        <Link to="/" aria-label={strings.brand}><img src={logo} alt={strings.brand} className="-my-2 h-14 w-auto" /></Link>
        <nav className="flex items-center gap-1">
          {me.role === 'student' && (
            <>
              <Link to="/book" className={link} activeProps={active}>{strings.nav.book}</Link>
              <Link to="/sessions" className={link} activeProps={active}>{strings.nav.sessions}</Link>
              <Link to="/messages" className={link} activeProps={active}>{strings.nav.messages} <UnreadBadge /></Link>
            </>
          )}
          {me.role === 'coach' && <Link to="/availability" className={link} activeProps={active}>{strings.nav.availability}</Link>}
          {me.role === 'enrollment_admin' && <Link to="/students" className={link} activeProps={active}>{strings.nav.students}</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <ZoneSelect />
          <span className="hidden text-sm sm:inline">{me.name}</span>
          {AUTH_MODE === 'dev' ? (
            <>
              <Badge tone="bad">{strings.devMode}</Badge>
              <Button size="sm" variant="outline" className="text-neutral-900" onClick={signOut}>{strings.switchUser}</Button>
            </>
          ) : (
            <UserButton />
          )}
        </div>
      </div>
    </header>
  )
}
