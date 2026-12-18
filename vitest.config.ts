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
      //   As of 2024-12-18 (3200 tests):
      //   statements: 80.63%, branches: 80.41%, functions: 87.04%, lines: 80.63%
      //
      // Thresholds set to actual measured values (rounded down to nearest 0.1%)
      // to prevent silent regressions. Do NOT lower these without fixing the
      // actual coverage gap first.
      thresholds: {
        statements: 80.6,
        branches: 80.4,
        functions: 87.0,
        lines: 80.6,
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
    // 2, not 4: at maxWorkers=4 the full `src/tools` suite hangs indefinitely
    // (no summary, no exit) on this project's Windows CI. At 2 the same 36
    // files / 732 tests finish in ~34s. Every file passes in isolation either
    // way, so this is a scheduler/starvation issue, not a failing test — but a
    // suite that never terminates is indistinguishable from a broken one, so
    // the safe value wins.
    maxWorkers: 2,
    minWorkers: 1,
  },
});
