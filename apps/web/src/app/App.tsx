import { useEffect } from 'react'
import { RouterProvider } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { getGetMeQueryKey, useGetMe, useUpdateMe } from '@/api/generated/endpoints/enrollment/enrollment'
import { NotRegistered } from '@/auth/NotRegistered'
import { errorCode } from '@/messages/errors'
import { strings } from '@/messages/strings'
import { browserZone } from '@/time/zone'
import { MeContext } from './MeContext'
import { router } from './router'

export function App() {
  const queryClient = useQueryClient()
  const me = useGetMe({ query: { retry: false } })
  const update = useUpdateMe({ mutation: { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }) } })
  const needsZone = me.data && !me.data.timezoneConfirmed

  // First login: adopt the browser's zone once.
  useEffect(() => {
    if (needsZone) update.mutate({ data: { timezone: browserZone() } })
  }, [needsZone])

  if (errorCode(me.error) === 'NOT_REGISTERED') return <NotRegistered />
  if (me.error) return <p className="p-8 text-destructive">{(me.error as Error).message}</p>
  if (!me.data) return <p className="p-8">{strings.loading}</p>
  return (
    <MeContext.Provider value={me.data}>
      <RouterProvider router={router} context={{ me: me.data }} />
    </MeContext.Provider>
  )
}
