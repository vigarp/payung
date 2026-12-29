import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '~': rootDir,
      '@': rootDir
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      include: [
        'shared/**/*.ts',
        'utils/**/*.ts',
        'server/domain/**/*.ts',
        'server/application/**/*.ts',
        'server/infrastructure/**/*.ts',
        'server/middleware/**/*.ts'
      ],
      exclude: ['**/*.d.ts', '**/types/**'],
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 90,
        statements: 95
      }
    }
  }
})
