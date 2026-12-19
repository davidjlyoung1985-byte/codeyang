import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'vscode-extension/**', 'src/sandbox/sandbox-runner.js', 'scripts/**', 'docs/**', '**/*.bench.ts'],
  },
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.eslint.json',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-floating-promises': 'error',
      // Off: too many false positives with interface implementations (Gateway/CircuitBreaker/tool defs)
      // that require async for interface compliance even when no await needed
      '@typescript-eslint/require-await': 'off',
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      'eqeqeq': ['error', 'always'],
    },
  },
  // Library modules should route diagnostics through `logger`, not `console`.
  // CLI-facing code (commands/, ui/, index.ts, bridge entrypoints) is exempt —
  // there `console` *is* the user interface.
  {
    files: [
      'src/agent/**/*.ts',
      'src/tools/**/*.ts',
      'src/mcp/**/*.ts',
      'src/recovery/**/*.ts',
      'src/security/**/*.ts',
      'src/gateway/**/*.ts',
      'src/planner/**/*.ts',
      'src/tot/**/*.ts',
      'src/a2a/**/*.ts',
      'src/closed-loop/**/*.ts',
      'src/tracing/**/*.ts',
      'src/circuit-breaker/**/*.ts',
      'src/permission/**/*.ts',
      'src/sandbox/**/*.ts',
      'src/utils/**/*.ts',
      'src/experimental/**/*.ts',
      'src/qt/**/*.ts',
    ],
    rules: {
      'no-console': 'error',
    },
  },
  // logger itself, plus a handful of utilities that intentionally write straight
  // to the console (startup pre-flight, debug assertions, test helpers, CLI UI helpers).
  // These must be listed *after* the rule above so they win.
  {
    files: [
      'src/utils/logger.ts',
      'src/utils/debug.ts',
      'src/utils/nodeVersionCheck.ts',
      'src/utils/testHelpers.ts',
      'src/utils/diffPreview.ts',  // CLI diff display
      'src/utils/imageInput.ts',   // CLI image input handler
    ],
    rules: {
      'no-console': 'off',
    },
  },
  // Tests may log freely.
  {
    files: ['**/*.test.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  // ── Security single-source-of-truth guard ──────────────────────────
  //
  // `src/security/ssrf.ts` owns IP classification. It previously existed in
  // three near-identical copies (src/utils/securityValidation.ts,
  // src/utils/inputValidation.ts, src/tools/NetworkTool.ts). The two utils
  // copies silently drifted — one had no IPv6 handling at all, the exact bug
  // ssrf.ts documents fixing. The duplicates are deleted; this rule stops them
  // coming back.
  //
  // `src/tools/NetworkTool.ts` is exempt for the *name* only: its
  // `validateUrl` is async, performs DNS resolution, and returns an error
  // string — it composes `isPrivateIP` rather than re-implementing it. It is
  // still forbidden from defining its own `isPrivateIP`.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/security/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'FunctionDeclaration[id.name=/^(isPrivateIP|isPrivateIPv6)$/]',
          message:
            'IP classification has exactly one implementation. Import `isPrivateIP` from src/security/ssrf.ts instead of defining another copy — the previous copies drifted and lost IPv6 handling.',
        },
      ],
    },
  },
);
