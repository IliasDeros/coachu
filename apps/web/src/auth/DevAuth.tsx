import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { setTokenGetter } from '@/api/fetcher'
import { AuthContext } from './AuthContext'
import { DevLogin } from './DevLogin'

const KEY = 'coachu.devEmail'

export function DevAuth({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(() => localStorage.getItem(KEY))
  const queryClient = useQueryClient()
  setTokenGetter(async () => (email ? `dev:${email}` : null))

  const signOut = useCallback(() => {
    localStorage.removeItem(KEY)
    setEmail(null)
    queryClient.clear()
  }, [queryClient])
  const value = useMemo(() => ({ mode: 'dev' as const, signOut }), [signOut])

  if (!email) {
    return (
      <DevLogin
        onPick={(e) => {
          localStorage.setItem(KEY, e)
          queryClient.clear()
          setEmail(e)
        }}
      />
    )
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
