/**
 * Tests for performance utilities
 */
import { describe, it, expect } from 'vitest';
import {
  getCachedConfig,
  clearConfigCache,
  getCachedToolDefinition,
  memoize,
  debounce,
  throttle,
  Lazy,
} from './performance.js';

describe('Performance utilities', () => {
  describe('getCachedConfig', () => {
    it('should cache configuration values', () => {
      let callCount = 0;
      const generator = () => {
        callCount++;
        return { value: 42 };
      };

      const result1 = getCachedConfig('test', generator);
      const result2 = getCachedConfig('test', generator);

      expect(result1).toEqual({ value: 42 });
      expect(result2).toEqual({ value: 42 });
      expect(callCount).toBe(1); // Generator called only once
    });

    it('should clear cache when requested', () => {
      let callCount = 0;
      const generator = () => {
        callCount++;
        return { value: 42 };
      };

      getCachedConfig('test-clear', generator);
      clearConfigCache('test-clear');
      getCachedConfig('test-clear', generator);

      expect(callCount).toBe(2); // Generator called twice after clear
    });
  });

  describe('getCachedToolDefinition', () => {
    it('should cache tool definitions', () => {
      let callCount = 0;
      const generator = () => {
        callCount++;
        return { name: 'Read', description: 'Read file' };
      };

      const result1 = getCachedToolDefinition('Read', generator);
      getCachedToolDefinition('Read', generator);

      expect(result1.name).toBe('Read');
      expect(callCount).toBe(1);
    });
  });

  describe('memoize', () => {
    it('should memoize function results', () => {
      let callCount = 0;
      const fn = (x: number) => {
        callCount++;
        return x * 2;
      };

      const memoized = memoize(fn);

      expect(memoized(5)).toBe(10);
      expect(memoized(5)).toBe(10);
      expect(callCount).toBe(1);
    });
  });

  describe('debounce', () => {
    it('should debounce function calls', async () => {
      let callCount = 0;
      const fn = () => {
        callCount++;
      };

      const debounced = debounce(fn, 50);

      debounced();
      debounced();
      debounced();

      expect(callCount).toBe(0);

      await new Promise((r) => setTimeout(r, 60));

      expect(callCount).toBe(1);
    });
  });

  describe('throttle', () => {
    it('should throttle function calls', async () => {
      let callCount = 0;
      const fn = () => {
        callCount++;
      };

      const throttled = throttle(fn, 50);

      throttled();
      throttled();
      throttled();

      expect(callCount).toBe(1);

      await new Promise((r) => setTimeout(r, 60));

      throttled();

      expect(callCount).toBe(2);
    });
  });

  describe('Lazy', () => {
    it('should lazily initialize values', () => {
      let callCount = 0;
      const lazy = new Lazy(() => {
        callCount++;
        return 42;
      });

      expect(callCount).toBe(0);

      expect(lazy.get()).toBe(42);
      expect(callCount).toBe(1);

      expect(lazy.get()).toBe(42);
      expect(callCount).toBe(1); // Not called again
    });

    it('should reset lazy value', () => {
      let callCount = 0;
      const lazy = new Lazy(() => {
        callCount++;
        return 42;
      });

      lazy.get();
      lazy.reset();
      lazy.get();

      expect(callCount).toBe(2);
    });
  });
});
