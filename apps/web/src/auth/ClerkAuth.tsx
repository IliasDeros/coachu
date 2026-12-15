import { ClerkProvider, SignIn, useAuth } from '@clerk/react'
import { useMemo, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { setTokenGetter } from '@/api/fetcher'
import { strings } from '@/messages/strings'
import { AuthContext } from './AuthContext'

function Gate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth()
  const queryClient = useQueryClient()
  setTokenGetter(() => getToken())
  const value = useMemo(
    () => ({ mode: 'clerk' as const, signOut: () => void signOut().then(() => queryClient.clear()) }),
    [signOut, queryClient],
  )
  if (!isLoaded) return <p className="p-8">{strings.loading}</p>
  if (!isSignedIn) {
    return (
      <div className="mt-12 flex flex-col items-center gap-4">
        <h1 className="text-2xl font-bold text-primary">{strings.brand}</h1>
        <SignIn routing="hash" />
      </div>
    )
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function ClerkAuth({ children }: { children: ReactNode }) {
  const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined
  if (!key) return <p className="p-8 text-destructive">VITE_CLERK_PUBLISHABLE_KEY is missing. Set it in .env, or use AUTH_MODE=dev.</p>
  return (
    <ClerkProvider publishableKey={key}>
      <Gate>{children}</Gate>
    </ClerkProvider>
  )
}
