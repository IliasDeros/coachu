import 'dotenv/config'
import { buildApp } from './app'
import { parseConfig } from './platform/config'
import { SystemClock } from './platform/clock'
import { createPrisma } from './platform/db'
import { InProcessEventBus } from './platform/events'
import { ClerkAuthVerifier } from './platform/auth/clerk'
import { DevAuthVerifier } from './platform/auth/dev'

const config = parseConfig()
const prisma = createPrisma(config.DATABASE_URL)
const authVerifier =
  config.AUTH_MODE === 'dev'
    ? new DevAuthVerifier()
    : new ClerkAuthVerifier({ publishableKey: config.CLERK_PUBLISHABLE_KEY!, secretKey: config.CLERK_SECRET_KEY! })

const app = await buildApp({ prisma, clock: new SystemClock(), bus: new InProcessEventBus(), authVerifier, config })
await app.listen({ port: config.PORT, host: '0.0.0.0' })
