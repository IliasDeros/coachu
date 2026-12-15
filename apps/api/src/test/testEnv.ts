import 'dotenv/config'

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://coachu:coachu@localhost:5432/coachu_test'
