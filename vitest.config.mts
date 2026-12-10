// Vitest settings: where the tests live and how they are found.
// Tests run on your own computer, not inside Forge, so they never call Forge APIs.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only files named *.test.ts inside the test/ folder are run.
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
