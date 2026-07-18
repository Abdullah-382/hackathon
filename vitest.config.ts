import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    // Contract A5: @testing-library/react only registers automatic cleanup when a global
    // afterEach exists. Without globals:true every render() accumulates in the same jsdom
    // document and singular queries throw "found multiple elements".
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // Contract A5: environmentMatchGlobs is deprecated in v3 / removed in v4.
    // Component tests carry `// @vitest-environment jsdom` docblocks instead.
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      // Contract A4: `server-only` only no-ops under the react-server export condition.
      // Under plain Vitest resolution its body throws, killing every test in any file
      // that imports it transitively.
      'server-only': path.resolve(__dirname, 'vitest.server-only-stub.ts'),
    },
  },
});
