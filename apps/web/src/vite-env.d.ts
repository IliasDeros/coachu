/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_AUTH_MODE?: 'clerk' | 'dev'
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string
}
