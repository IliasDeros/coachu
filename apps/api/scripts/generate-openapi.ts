// Builds the app with fake deps (no DB connection) and writes openapi.json.
import { writeFileSync } from 'node:fs'
import { buildApp } from '../src/app'
import { SystemClock } from '../src/platform/clock'
import { createPrisma } from '../src/platform/db'
import { InProcessEventBus } from '../src/platform/events'
import { DevAuthVerifier } from '../src/platform/auth/dev'

// Dev mode is used only to include the picker route in the spec; Prisma connects lazily.
const app = await buildApp({
  prisma: createPrisma('postgresql://unused:unused@localhost:5432/unused'),
  clock: new SystemClock(),
  bus: new InProcessEventBus(),
  authVerifier: new DevAuthVerifier(),
  config: { AUTH_MODE: 'dev', LOG_LEVEL: 'silent' },
  logger: false,
})
await app.ready()
writeFileSync(new URL('../openapi.json', import.meta.url), JSON.stringify(app.swagger(), null, 2) + '\n')
await app.close()
console.log('openapi.json written')
process.exit(0)
