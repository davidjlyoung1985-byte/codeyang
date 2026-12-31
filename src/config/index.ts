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
  cyHome?: string;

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
    apiKey: envSecret('CY_API_KEY', ''),
    provider: envString('CY_PROVIDER', 'deepseek') as Config['provider'],
    baseURL: envString('CY_BASE_URL', '') || undefined,
    model: envString('CY_MODEL', 'deepseek-chat'),
    maxTokens: envInt('CY_MAX_TOKENS', 32000),

    // Timeouts
    streamTimeout: envInt('CY_STREAM_TIMEOUT', 300000),
    // The env var is in SECONDS (see src/config/env.ts and tools/BashTool.ts);
    // converted here so the public Config type keeps its millisecond contract.
    bashTimeout: envInt('CY_BASH_TIMEOUT', 60) * 1000,

    // Rate Limits
    bashMaxOutput: envInt('CY_BASH_MAX_OUTPUT', 102400),

    // Paths
    cyHome: envString('CY_HOME', '') || undefined,

    // Debug
    debug: envBool('CY_DEBUG', false),
    debugFilter: envList('CY_DEBUG_FILTER'),

    // Features
    autoVerify: envBool('CY_AUTO_VERIFY', true),
    autoFixOnError: envBool('CY_AUTO_FIX', true),
    watchMode: envBool('CY_WATCH', true),

    // Agent
    maxTurns: envInt('CY_MAX_TURNS', 50),
    maxRetries: envInt('CY_MAX_RETRIES', 3),

    // Circuit Breaker
    circuitBreaker: {
      threshold: envInt('CY_CB_THRESHOLD', 5),
      resetMs: envInt('CY_CB_RESET_MS', 30000),
      slowMs: envInt('CY_CB_SLOW_MS', 30000),
      window: envInt('CY_CB_WINDOW', 50),
      rate: envFloat('CY_CB_RATE', 0.5),
      minReq: envInt('CY_CB_MIN_REQ', 10),
    },

    // Sandbox
    sandbox: {
      blockNetwork: envBool('CY_SANDBOX_BLOCK_NETWORK', false),
    },

    // Planner — default true, matching the declared spec and agent/config.ts.
    planner: {
      enabled: envBool('CY_PLANNER', true),
    },

    // Reflexion — default true, matching the declared spec and agent/config.ts.
    reflexion: {
      enabled: envBool('CY_REFLEXION', true),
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
    errors.push('CY_API_KEY is required');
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
