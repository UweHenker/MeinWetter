import { defineConfig } from 'vitest/config';

/** Live-Tests gegen echte APIs: `npm run test:live`. Nicht Teil von `npm test`. */
export default defineConfig({
  test: {
    include: ['tests/live/**/*.live.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
