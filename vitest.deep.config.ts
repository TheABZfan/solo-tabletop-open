import { defineConfig } from 'vitest/config'

// Deep checks: slow, many-run tests kept out of the everyday `npm test`. Run with `npm run test:deep`.
export default defineConfig({
  test: {
    include: ['tests/deep/**/*.test.ts'],
    environment: 'node',
    testTimeout: 300000
  }
})
