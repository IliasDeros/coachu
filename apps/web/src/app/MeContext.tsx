import { createContext, useContext } from 'react'
import type { GetMe200 } from '@/api/generated/model'

export const MeContext = createContext<GetMe200 | null>(null)
export const useMe = () => {
  const me = useContext(MeContext)
  if (!me) throw new Error('MeContext missing')
  return me
}
export const homeFor = (role: GetMe200['role']) => (role === 'student' ? '/book' : role === 'coach' ? '/availability' : '/students')
