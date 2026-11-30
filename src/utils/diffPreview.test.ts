import { describe, test, expect } from 'vitest';
import { generateDiffPreview } from './diffPreview.js';

describe('diffPreview', () => {
  test('should generate diff for simple changes', () => {
    const oldContent = 'line 1\nline 2\nline 3';
    const newContent = 'line 1\nmodified line 2\nline 3';
    const diff = generateDiffPreview('test.txt', oldContent, newContent);

    expect(diff).toContain('test.txt');
    expect(diff).toContain('-line 2');
    expect(diff).toContain('+modified line 2');
  });

  test('should handle additions', () => {
    const oldContent = 'line 1\nline 2';
    const newContent = 'line 1\nline 2\nline 3';
    const diff = generateDiffPreview('test.txt', oldContent, newContent);

    expect(diff).toContain('+line 3');
  });

  test('should handle deletions', () => {
    const oldContent = 'line 1\nline 2\nline 3';
    const newContent = 'line 1\nline 3';
    const diff = generateDiffPreview('test.txt', oldContent, newContent);

    expect(diff).toContain('-line 2');
  });

  test('should return "No changes" for identical content', () => {
    const content = 'line 1\nline 2\nline 3';
    const diff = generateDiffPreview('test.txt', content, content);

    expect(diff).toContain('No changes');
  });

  test('should handle multiline changes', () => {
    const oldContent = 'function foo() {\n  return 1;\n}';
    const newContent = 'function foo() {\n  return 2;\n}';
    const diff = generateDiffPreview('code.js', oldContent, newContent);

    expect(diff).toContain('-  return 1;');
    expect(diff).toContain('+  return 2;');
  });

  test('should handle new file creation', () => {
    const oldContent = '';
    const newContent = 'Hello World';
    const diff = generateDiffPreview('new.txt', oldContent, newContent);

    expect(diff).toContain('+Hello World');
  });
});
