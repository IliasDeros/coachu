import { createContext, useContext } from 'react'

export interface AuthCtx {
  mode: 'clerk' | 'dev'
  signOut: () => void
}
export const AuthContext = createContext<AuthCtx | null>(null)
export const useAuthCtx = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('AuthContext missing')
  return ctx
}
export const AUTH_MODE: 'clerk' | 'dev' = import.meta.env.VITE_AUTH_MODE === 'dev' ? 'dev' : 'clerk'
