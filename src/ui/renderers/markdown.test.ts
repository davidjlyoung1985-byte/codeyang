/**
 * Tests for markdown rendering utilities
 */
import { describe, it, expect } from 'vitest';
import { renderInlineMarkdown, renderMarkdown } from './markdown.js';

describe('renderInlineMarkdown', () => {
  it('should render inline code with backticks', () => {
    const result = renderInlineMarkdown('Use `npm install` to install');
    expect(result).toContain('npm install');
  });

  it('should render bold text', () => {
    const result = renderInlineMarkdown('This is **bold** text');
    expect(result).toContain('bold');
  });

  it('should render italic text', () => {
    const result = renderInlineMarkdown('This is *italic* text');
    expect(result).toContain('italic');
  });

  it('should not confuse bold and italic', () => {
    const result = renderInlineMarkdown('**bold** and *italic*');
    expect(result).toContain('bold');
    expect(result).toContain('italic');
  });

  it('should render links', () => {
    const result = renderInlineMarkdown('Visit [Google](https://google.com)');
    expect(result).toContain('Google');
    expect(result).toContain('https://google.com');
  });

  it('should handle multiple inline elements', () => {
    const result = renderInlineMarkdown('Use `code` with **bold** and *italic*');
    expect(result).toContain('code');
    expect(result).toContain('bold');
    expect(result).toContain('italic');
  });

  it('should handle empty string', () => {
    const result = renderInlineMarkdown('');
    expect(result).toBe('\x1b[1m\x1b[35m\x1b[0m');
  });

  it('should handle plain text without markdown', () => {
    const result = renderInlineMarkdown('Plain text');
    expect(result).toContain('Plain text');
  });

  it('should handle nested backticks in code', () => {
    const result = renderInlineMarkdown('Use `function()`');
    expect(result).toContain('function()');
  });

  it('should handle multiple links', () => {
    const result = renderInlineMarkdown('[Link1](url1) and [Link2](url2)');
    expect(result).toContain('Link1');
    expect(result).toContain('url1');
    expect(result).toContain('Link2');
    expect(result).toContain('url2');
  });
});

describe('renderMarkdown', () => {
  describe('headers', () => {
    it('should render H1 headers', () => {
      const result = renderMarkdown('# Main Title');
      expect(result).toContain('Main Title');
    });

    it('should render H2 headers', () => {
      const result = renderMarkdown('## Section Title');
      expect(result).toContain('Section Title');
    });

    it('should render H3 headers', () => {
      const result = renderMarkdown('### Subsection');
      expect(result).toContain('Subsection');
    });

    it('should add spacing around H1', () => {
      const result = renderMarkdown('# Title\ntext');
      const lines = result.split('\n');
      expect(lines.length).toBeGreaterThan(2);
    });
  });

  describe('code blocks', () => {
    it('should render code blocks', () => {
      const markdown = '```\nconst x = 1;\n```';
      const result = renderMarkdown(markdown);
      expect(result).toContain('const x = 1;');
      expect(result).toContain('┌');
      expect(result).toContain('└');
    });

    it('should render code blocks with language', () => {
      const markdown = '```javascript\nconst x = 1;\n```';
      const result = renderMarkdown(markdown);
      expect(result).toContain('const x = 1;');
      expect(result).toContain('javascript');
    });

    it('should render multiline code blocks', () => {
      const markdown = '```\nline 1\nline 2\nline 3\n```';
      const result = renderMarkdown(markdown);
      expect(result).toContain('line 1');
      expect(result).toContain('line 2');
      expect(result).toContain('line 3');
    });

    it('should handle empty code blocks', () => {
      const markdown = '```\n```';
      const result = renderMarkdown(markdown);
      expect(result).toContain('┌');
      expect(result).toContain('└');
    });
  });

  describe('lists', () => {
    it('should render unordered lists with dash', () => {
      const markdown = '- Item 1\n- Item 2';
      const result = renderMarkdown(markdown);
      expect(result).toContain('•');
      expect(result).toContain('Item 1');
      expect(result).toContain('Item 2');
    });

    it('should render unordered lists with asterisk', () => {
      const markdown = '* Item 1\n* Item 2';
      const result = renderMarkdown(markdown);
      expect(result).toContain('•');
      expect(result).toContain('Item 1');
    });

    it('should render unordered lists with plus', () => {
      const markdown = '+ Item 1\n+ Item 2';
      const result = renderMarkdown(markdown);
      expect(result).toContain('•');
      expect(result).toContain('Item 1');
    });

    it('should render ordered lists', () => {
      const markdown = '1. First\n2. Second\n3. Third';
      const result = renderMarkdown(markdown);
      expect(result).toContain('1.');
      expect(result).toContain('2.');
      expect(result).toContain('3.');
      expect(result).toContain('First');
      expect(result).toContain('Second');
      expect(result).toContain('Third');
    });

    it('should render indented lists', () => {
      const markdown = '  - Indented item';
      const result = renderMarkdown(markdown);
      expect(result).toContain('•');
      expect(result).toContain('Indented item');
    });
  });

  describe('blockquotes', () => {
    it('should render blockquotes', () => {
      const markdown = '> This is a quote';
      const result = renderMarkdown(markdown);
      expect(result).toContain('│');
      expect(result).toContain('This is a quote');
    });

    it('should render multiple blockquote lines', () => {
      const markdown = '> Line 1\n> Line 2';
      const result = renderMarkdown(markdown);
      expect(result).toContain('Line 1');
      expect(result).toContain('Line 2');
    });
  });

  describe('thinking blocks', () => {
    it('should handle thinking tags', () => {
      const markdown = '<thinking>\nThinking content\n</thinking>';
      const result = renderMarkdown(markdown);
      expect(result).toContain('💭');
      expect(result).toContain('Thinking content');
    });

    it('should handle thinking_mode tags', () => {
      const markdown = '<thinking_mode>\nThinking content\n</thinking_mode>';
      const result = renderMarkdown(markdown);
      expect(result).toContain('💭');
      expect(result).toContain('Thinking content');
    });

    it('should collapse multiple thinking lines', () => {
      const markdown = '<thinking>\nLine 1\nLine 2\nLine 3\n</thinking>';
      const result = renderMarkdown(markdown);
      expect(result).toContain('💭');
      expect(result).toContain('Line 1');
      expect(result).toContain('Line 2');
    });

    it('should ignore empty thinking blocks', () => {
      const markdown = '<thinking>\n\n\n</thinking>';
      const result = renderMarkdown(markdown);
      expect(result).not.toContain('💭');
    });
  });

  describe('mixed content', () => {
    it('should render mixed markdown elements', () => {
      const markdown = `# Title

This is **bold** and *italic* with \`code\`.

- Item 1
- Item 2

\`\`\`javascript
const x = 1;
\`\`\`

> Quote text`;

      const result = renderMarkdown(markdown);
      expect(result).toContain('Title');
      expect(result).toContain('bold');
      expect(result).toContain('italic');
      expect(result).toContain('code');
      expect(result).toContain('•');
      expect(result).toContain('Item 1');
      expect(result).toContain('const x = 1;');
      expect(result).toContain('javascript');
      expect(result).toContain('│');
      expect(result).toContain('Quote text');
    });

    it('should preserve empty lines', () => {
      const markdown = 'Line 1\n\nLine 2';
      const result = renderMarkdown(markdown);
      const lines = result.split('\n');
      expect(lines.length).toBe(3);
    });
  });

  describe('edge cases', () => {
    it('should handle empty string', () => {
      const result = renderMarkdown('');
      expect(result).toBe('');
    });

    it('should handle single line', () => {
      const result = renderMarkdown('Single line');
      expect(result).toContain('Single line');
    });

    it('should handle only whitespace', () => {
      const markdown = '   \n  \n   ';
      const result = renderMarkdown(markdown);
      expect(result).toBe('\n\n');
    });

    it('should handle unclosed code block', () => {
      const markdown = '```\ncode line 1\ncode line 2';
      const result = renderMarkdown(markdown);
      // Should not render as code block since it's not closed
      expect(result).not.toContain('┌');
    });

    it('should handle unclosed thinking block', () => {
      const markdown = '<thinking>\nThinking content\nMore content';
      const result = renderMarkdown(markdown);
      // Should handle gracefully
      expect(result).not.toContain('💭');
    });
  });
});
