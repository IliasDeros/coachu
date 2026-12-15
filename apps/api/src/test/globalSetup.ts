import { execSync } from 'node:child_process'
import pg from 'pg'
import { TEST_DATABASE_URL } from './testEnv'

/** Creates coachu_test if missing and applies the migrations to it. */
export default async function setup() {
  const url = new URL(TEST_DATABASE_URL)
  const dbName = url.pathname.slice(1)
  const admin = new URL(TEST_DATABASE_URL)
  admin.pathname = '/postgres'
  const client = new pg.Client({ connectionString: admin.toString() })
  await client.connect()
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
  if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName}"`)
  await client.end()
  execSync('npx prisma migrate deploy', {
    cwd: new URL('../..', import.meta.url).pathname,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  })
}
