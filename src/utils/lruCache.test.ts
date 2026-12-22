/**
 * Tests for LRU Cache
 */
import { describe, it, expect } from 'vitest';
// The module file is `lruCache.ts`. This import used to say './LRUCache.js',
// which only resolved because Windows and macOS filesystems are
// case-insensitive: on Linux the whole file failed to load with
// ERR_MODULE_NOT_FOUND before a single test ran.
import { LRUCache } from './lruCache.js';

describe('LRUCache', () => {
  it('should store and retrieve values', () => {
    const cache = new LRUCache<string, number>(3);

    cache.set('a', 1);
    cache.set('b', 2);

    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBe(2);
  });

  it('should evict least recently used item when full', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3); // Should evict 'a'

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
  });

  it('should update LRU order on get', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a'); // Access 'a', making it most recent
    cache.set('c', 3); // Should evict 'b', not 'a'

    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
  });

  it('should handle updates to existing keys', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);
    cache.set('a', 10); // Update value

    expect(cache.get('a')).toBe(10);
    expect(cache.size).toBe(1);
  });

  it('should support has operation', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);

    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
  });

  it('should support delete operation', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);
    cache.set('b', 2);

    expect(cache.delete('a')).toBe(true);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(1);
  });

  it('should support clear operation', () => {
    const cache = new LRUCache<string, number>(2);

    cache.set('a', 1);
    cache.set('b', 2);

    cache.clear();

    expect(cache.size).toBe(0);
    expect(cache.get('a')).toBeUndefined();
  });
});
