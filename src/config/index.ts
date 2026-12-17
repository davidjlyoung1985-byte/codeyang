/**
 * Unified Configuration Management
 *
 * Centralized, type-safe configuration with validation and environment variable support.
 * Uses typed envReader for all environment variable access.
 */

import { envString, envInt, envFloat, envBool, envList, envSecret } from './envReader.js';

export interface CircuitBreakerConfig {
  threshold: number;
  resetMs: number;
  slowMs: number;
  window: number;
  rate: number;
  minReq: number;
}

export interface Config {
  // API Configuration
  apiKey: string;
  provider: 'anthropic' | 'deepseek' | 'openai';
  baseURL?: string;
  model: string;
  maxTokens: number;

  // Timeouts (milliseconds)
  streamTimeout: number;
  bashTimeout: number;

  // Rate Limits
  bashMaxOutput: number;

  // Paths
  codeyangHome?: string;

  // Debug
  debug: boolean;
  debugFilter: string[];

  // Features
  autoVerify: boolean;
  autoFixOnError: boolean;
  watchMode: boolean;

  // Agent
  maxTurns: number;
  maxRetries: number;

  // Circuit Breaker
  circuitBreaker: CircuitBreakerConfig;

  // Sandbox
  sandbox: {
    blockNetwork: boolean;
  };

  // Planner
  planner: {
    enabled: boolean;
  };

  // Reflexion
  reflexion: {
    enabled: boolean;
  };
}

/**
 * Load configuration from environment variables using typed envReader
 */
export function loadConfig(): Config {
  const config: Config = {
    // API
    apiKey: envSecret('CODEYANG_API_KEY', ''),
    provider: envString('CODEYANG_PROVIDER', 'deepseek') as Config['provider'],
    baseURL: envString('CODEYANG_BASE_URL', '') || undefined,
    model: envString('CODEYANG_MODEL', 'deepseek-chat'),
    maxTokens: envInt('CODEYANG_MAX_TOKENS', 32000),

    // Timeouts
    streamTimeout: envInt('CODEYANG_STREAM_TIMEOUT', 300000),
    // The env var is in SECONDS (see src/config/env.ts and tools/BashTool.ts);
    // converted here so the public Config type keeps its millisecond contract.
    bashTimeout: envInt('CODEYANG_BASH_TIMEOUT', 60) * 1000,

    // Rate Limits
    bashMaxOutput: envInt('CODEYANG_BASH_MAX_OUTPUT', 102400),

    // Paths
    codeyangHome: envString('CODEYANG_HOME', '') || undefined,

    // Debug
    debug: envBool('CODEYANG_DEBUG', false),
    debugFilter: envList('CODEYANG_DEBUG_FILTER'),

    // Features
    autoVerify: envBool('CODEYANG_AUTO_VERIFY', true),
    autoFixOnError: envBool('CODEYANG_AUTO_FIX', true),
    watchMode: envBool('CODEYANG_WATCH', true),

    // Agent
    maxTurns: envInt('CODEYANG_MAX_TURNS', 50),
    maxRetries: envInt('CODEYANG_MAX_RETRIES', 3),

    // Circuit Breaker
    circuitBreaker: {
      threshold: envInt('CODEYANG_CB_THRESHOLD', 5),
      resetMs: envInt('CODEYANG_CB_RESET_MS', 30000),
      slowMs: envInt('CODEYANG_CB_SLOW_MS', 30000),
      window: envInt('CODEYANG_CB_WINDOW', 50),
      rate: envFloat('CODEYANG_CB_RATE', 0.5),
      minReq: envInt('CODEYANG_CB_MIN_REQ', 10),
    },

    // Sandbox
    sandbox: {
      blockNetwork: envBool('CODEYANG_SANDBOX_BLOCK_NETWORK', false),
    },

    // Planner — default true, matching the declared spec and agent/config.ts.
    planner: {
      enabled: envBool('CODEYANG_PLANNER', true),
    },

    // Reflexion — default true, matching the declared spec and agent/config.ts.
    reflexion: {
      enabled: envBool('CODEYANG_REFLEXION', true),
    },
  };

  // Validation
  validateConfig(config);

  return config;
}

/**
 * Validate configuration
 */
function validateConfig(config: Config): void {
  const errors: string[] = [];

  if (!config.apiKey) {
    errors.push('CODEYANG_API_KEY is required');
  }

  if (!['anthropic', 'deepseek', 'openai'].includes(config.provider)) {
    errors.push(`Invalid provider: ${config.provider}. Must be anthropic, deepseek, or openai`);
  }

  if (config.maxTokens <= 0) {
    errors.push('maxTokens must be positive');
  }

  if (config.streamTimeout <= 0) {
    errors.push('streamTimeout must be positive');
  }

  if (config.bashTimeout <= 0) {
    errors.push('bashTimeout must be positive');
  }

  if (config.circuitBreaker.rate < 0 || config.circuitBreaker.rate > 1) {
    errors.push('circuitBreaker.rate must be between 0 and 1');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

/**
 * Get current configuration
 */
let cachedConfig: Config | null = null;

export function getConfig(): Config {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}

/**
 * Reload configuration (for config file changes)
 */
export function reloadConfig(): Config {
  cachedConfig = loadConfig();
  return cachedConfig;
}

/**
 * Update configuration (for testing)
 */
export function setConfig(config: Partial<Config>): void {
  cachedConfig = { ...getConfig(), ...config };
}

/**
 * Clear configuration cache (for testing)
 */
export function clearConfigCache(): void {
  cachedConfig = null;
}
