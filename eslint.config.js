import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const others = (self) => ['enrollment', 'scheduling', 'notifications'].filter((m) => m !== self)
const boundary = (self) => ({
  files: [`apps/api/src/modules/${self}/**/*.ts`],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: others(self).map((m) => ({
        group: [`**/modules/${m}/*`, `**/${m}/application/*`, `**/${m}/domain/*`, `**/${m}/infra/*`, `**/${m}/infra/**`],
        message: `Import from modules/${m} only through its index.ts (public surface).`,
      })),
    }],
  },
})

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/generated/**', 'apps/web/src/api/generated/**', 'apps/api/openapi.json'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  boundary('enrollment'),
  boundary('scheduling'),
  boundary('notifications'),
  {
    // domain/ is pure: no infra, Fastify or Prisma.
    files: ['apps/api/src/modules/*/domain/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['**/infra/*', '**/infra/**'], message: 'domain/ must not import infra/.' },
          { group: ['fastify', 'fastify/*', '@prisma/*', '**/generated/prisma/*', '**/platform/db'], message: 'domain/ must not import Fastify or Prisma.' },
        ],
      }],
    },
  },
)
