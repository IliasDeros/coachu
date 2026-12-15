import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { App } from './app/App'
import { AUTH_MODE } from './auth/AuthContext'
import { ClerkAuth } from './auth/ClerkAuth'
import { DevAuth } from './auth/DevAuth'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, err) => {
        const status = (err as { status?: number }).status
        return !(status && status < 500) && count < 2
      },
    },
  },
})
const Auth = AUTH_MODE === 'dev' ? DevAuth : ClerkAuth

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Auth>
        <App />
      </Auth>
    </QueryClientProvider>
  </StrictMode>,
)
