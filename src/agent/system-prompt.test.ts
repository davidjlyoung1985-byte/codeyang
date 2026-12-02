import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { buildBaseSystemPrompt } from './system-prompt.js';
import { writeFileSync, unlinkSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

describe('buildBaseSystemPrompt', () => {
  const testDir = join(process.cwd(), '.test-system-prompt');
  const originalCwd = process.cwd();

  beforeEach(() => {
    if (!existsSync(testDir)) {
      mkdirSync(testDir, { recursive: true });
    }
    process.chdir(testDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    // Cleanup test files in test dir
    ['AGENTS.md', 'CODEYANG.md', 'CLAUDE.md'].forEach((name) => {
      const path = join(testDir, name);
      if (existsSync(path)) unlinkSync(path);
    });
    // Also cleanup in original cwd (in case test leaked)
    ['AGENTS.md', 'CODEYANG.md', 'CLAUDE.md'].forEach((name) => {
      const path = join(originalCwd, name);
      if (existsSync(path)) {
        try {
          unlinkSync(path);
        } catch {
          // Ignore if file doesn't exist or can't be deleted
        }
      }
    });
  });

  test('should include base system prompt', () => {
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('You are CodeYang');
  });

  test('should load AGENTS.md if present', () => {
    writeFileSync(join(testDir, 'AGENTS.md'), '# Test Instructions\n\nUse TDD.');
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('## Project Instructions');
    expect(prompt).toContain('Use TDD');
    expect(prompt).toContain('AGENTS.md');
  });

  test('should load CODEYANG.md if present', () => {
    writeFileSync(join(testDir, 'CODEYANG.md'), '# CodeYang Config\n\nPrefer concise code.');
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('## Project Instructions');
    expect(prompt).toContain('Prefer concise code');
    expect(prompt).toContain('CODEYANG.md');
  });

  test('should load CLAUDE.md if present', () => {
    writeFileSync(join(testDir, 'CLAUDE.md'), '# Claude Instructions\n\nBe helpful.');
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('## Project Instructions');
    expect(prompt).toContain('Be helpful');
    expect(prompt).toContain('CLAUDE.md');
  });

  test('should prioritize AGENTS.md over CODEYANG.md', () => {
    writeFileSync(join(testDir, 'AGENTS.md'), 'From AGENTS');
    writeFileSync(join(testDir, 'CODEYANG.md'), 'From CODEYANG');
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('From AGENTS');
    expect(prompt).not.toContain('From CODEYANG');
  });

  test('should walk up to parent directories', () => {
    const parentDir = join(testDir, '..');
    writeFileSync(join(parentDir, 'AGENTS.md'), 'Parent instructions');
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('Parent instructions');

    // Cleanup
    unlinkSync(join(parentDir, 'AGENTS.md'));
  });

  test('should not fail when no project instructions exist', () => {
    const prompt = buildBaseSystemPrompt();
    expect(prompt).toContain('You are CodeYang');
    expect(prompt).not.toContain('## Project Instructions');
  });
});
