import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { buildBaseSystemPrompt } from './system-prompt.js';
import { writeFileSync, unlinkSync, rmSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('buildBaseSystemPrompt', () => {
  // 绝不能指向仓库根目录：测试会在这里写 AGENTS.md / CODEYANG.md / CLAUDE.md，
  // 早先的版本把原始 cwd 当清理目标，跑一次全量测试就把仓库自己的
  // AGENTS.md 删掉了。整棵测试目录树都放在系统临时目录里。
  const testRoot = mkdtempSync(join(tmpdir(), 'codeyang-system-prompt-'));
  const testDir = join(testRoot, 'project');
  const originalCwd = process.cwd();

  beforeEach(() => {
    mkdirSync(testDir, { recursive: true });
    process.chdir(testDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(testRoot, { recursive: true, force: true });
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
