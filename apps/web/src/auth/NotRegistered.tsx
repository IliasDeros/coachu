import { Button } from '@/components/ui/button'
import { strings } from '@/messages/strings'
import { useAuthCtx } from './AuthContext'

export function NotRegistered() {
  const { signOut } = useAuthCtx()
  return (
    <div className="mx-auto mt-24 max-w-md space-y-4 px-4 text-center">
      <h1 className="text-2xl font-bold text-primary">{strings.brand}</h1>
      <p>{strings.notRegistered}</p>
      <Button onClick={signOut}>{strings.signOut}</Button>
    </div>
  )
}
