import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // `web/**` is included because the web bridge is an entry point with its own
    // security boundary (token-authenticated WebSocket). It shipped untested and
    // therefore unauthenticated; a test that never runs is not a test.
    include: ['src/**/*.test.ts', 'web/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/.git/**',
      '**/dist/**',
      'src/**/*.bench.ts',
      // Integration test that needs a live LLM API configuration.
      // (e2e.test.ts is fully mocked, so it runs in CI — do not exclude it.)
      'src/agent/Agent-integration.test.ts',
    ],
    globalSetup: './vitest.setup.ts',
    setupFiles: ['./vitest.isolate.ts'],
    coverage: {
      provider: 'v8',
      // json-summary feeds scripts/status-report.mjs (`npm run status`), which
      // fills the measured-metrics table in docs/STATUS.md.
      reporter: ['text', 'html', 'json-summary'],
      // Include EVERYTHING under src/. Excluding the modules with weak tests
      // (qt, experimental) made the headline number flattering but meaningless.
      // An honest 65% is worth more than a curated 77%.
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.bench.ts',
        'src/index.ts',
        'src/codeyangx.ts',
        'src/web-server.ts',
        'src/commands.ts',
        'src/bridge/types.ts',
        'src/sandbox/sandbox-runner.js',
        'src/tools/semantic-index.ts',
        'src/utils/testHelpers.ts',
      ],
      // Measured over ALL of src/ (including qt and experimental):
      //   As of 2026-12-28 (3453 tests):
      //   statements: 81.93%, branches: 81.77%, functions: 88.11%, lines: 81.93%
      //
      // Thresholds are the measured values floored with ~0.3pp of headroom, so a
      // genuinely random fluctuation does not red the build but a regression does.
      // Do NOT lower these without fixing the actual coverage gap first.
      thresholds: {
        statements: 81.6,
        branches: 81.4,
        functions: 87.8,
        lines: 81.6,
      },
      // Fail CI if thresholds not met
      reportOnFailure: true,
    },
    // Ensure test files are found on Windows with absolute paths
    root: __dirname,
    // Timer leaks have been fixed - no longer need forceExit
    //
    // Cap parallelism: several suites shell out to real `git`/`npx tsc`/
    // `npx eslint` or do heavy fs I/O. Uncapped (one worker per core) starves
    // them on Windows, causing wall-clock timeouts and flaky failures.
    //
    // Incrementally increased from 2 to 4 to test stability.
    // Previously: maxWorkers=4 caused hangs, but that may have been fixed by
    // other improvements. Testing to see if we can safely use 4 workers now.
    //
    // If this causes hangs again, revert to 3 (which is stable at ~92s).
    maxWorkers: 4,
    minWorkers: 1,
  },
});
