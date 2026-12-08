/**
 * Performance optimization utilities
 * Provides caching mechanisms to reduce redundant computations
 */

import { LRUCache } from './lruCache.js';

// Global caches
const configCache = new LRUCache<string, unknown>(50);
const toolDefinitionCache = new LRUCache<string, unknown>(100);
const fileReadCache = new LRUCache<string, { content: string; mtime: number }>(100);

/**
 * Cached configuration getter
 */
export function getCachedConfig<T>(key: string, generator: () => T): T {
  if (configCache.has(key)) {
    return configCache.get(key) as T;
  }
  const value = generator();
  configCache.set(key, value);
  return value;
}

/**
 * Clear configuration cache
 */
export function clearConfigCache(key?: string): void {
  if (key) {
    configCache.delete(key);
  } else {
    configCache.clear();
  }
}

/**
 * Cached tool definition getter
 */
export function getCachedToolDefinition<T>(toolName: string, generator: () => T): T {
  if (toolDefinitionCache.has(toolName)) {
    return toolDefinitionCache.get(toolName) as T;
  }
  const value = generator();
  toolDefinitionCache.set(toolName, value);
  return value;
}

/**
 * Clear tool definition cache
 */
export function clearToolCache(toolName?: string): void {
  if (toolName) {
    toolDefinitionCache.delete(toolName);
  } else {
    toolDefinitionCache.clear();
  }
}

/**
 * Cached file read with mtime check
 */
export function getCachedFileContent(path: string, mtime: number, reader: () => string): string {
  const cached = fileReadCache.get(path);
  if (cached && cached.mtime === mtime) {
    return cached.content;
  }
  const content = reader();
  fileReadCache.set(path, { content, mtime });
  return content;
}

/**
 * Clear file cache
 */
export function clearFileCache(path?: string): void {
  if (path) {
    fileReadCache.delete(path);
  } else {
    fileReadCache.clear();
  }
}

/**
 * Memoize function results
 */
export function memoize<Args extends unknown[], Result>(
  fn: (...args: Args) => Result,
  keyGenerator?: (...args: Args) => string,
): (...args: Args) => Result {
  const cache = new Map<string, Result>();

  return (...args: Args): Result => {
    const key = keyGenerator ? keyGenerator(...args) : JSON.stringify(args);

    if (cache.has(key)) {
      return cache.get(key)!;
    }

    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
}

/**
 * Debounce function calls
 */
export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  delayMs: number,
): (...args: Args) => void {
  let timeoutId: NodeJS.Timeout | null = null;

  return (...args: Args): void => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
      timeoutId = null;
    }, delayMs);
  };
}

/**
 * Throttle function calls
 */
export function throttle<Args extends unknown[]>(
  fn: (...args: Args) => void,
  delayMs: number,
): (...args: Args) => void {
  let lastCall = 0;

  return (...args: Args): void => {
    const now = Date.now();
    if (now - lastCall >= delayMs) {
      lastCall = now;
      fn(...args);
    }
  };
}

/**
 * Lazy value initialization
 */
export class Lazy<T> {
  private value: T | undefined;
  private initialized = false;

  constructor(private initializer: () => T) {}

  get(): T {
    if (!this.initialized) {
      this.value = this.initializer();
      this.initialized = true;
    }
    return this.value!;
  }

  reset(): void {
    this.value = undefined;
    this.initialized = false;
  }
}

/**
 * Performance monitoring decorator
 */
export function measureTime<T extends (...args: unknown[]) => unknown>(fn: T, label?: string): T {
  return ((...args: unknown[]) => {
    const start = performance.now();
    const result = fn(...args);
    const duration = performance.now() - start;

    if (duration > 100) {
      // Only log slow operations
      // eslint-disable-next-line no-console
      console.warn(`[Performance] ${label || fn.name} took ${duration.toFixed(2)}ms`);
    }

    return result;
  }) as T;
}
