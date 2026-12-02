/**
 * Tests for code quality commands: /review, /fix
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdReview, cmdFix } from './quality.js';
import type { CommandContext } from './types.js';

describe('Quality Commands', () => {
  let mockContext: CommandContext;
  let mockAgentRun: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockAgentRun = vi.fn().mockResolvedValue(undefined);

    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {
        run: mockAgentRun,
      },
      config: {},
    } as CommandContext;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('cmdReview', () => {
    it('should review specified file', async () => {
      const result = await cmdReview('/review src/index.ts', mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.showSystemMessage).toHaveBeenCalledWith('Reviewing: src/index.ts ...');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('src/index.ts'));
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('code review'));
    });

    it('should review current directory when no file specified', async () => {
      const result = await cmdReview('/review', mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.showSystemMessage).toHaveBeenCalledWith('Reviewing: . ...');
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('.'));
    });

    it('should handle trailing whitespace in file path', async () => {
      const result = await cmdReview('/review  src/test.ts  ', mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.showSystemMessage).toHaveBeenCalledWith('Reviewing: src/test.ts ...');
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('src/test.ts'));
    });

    it('should handle agent errors gracefully', async () => {
      const error = new Error('Agent failed');
      mockAgentRun.mockRejectedValue(error);

      const result = await cmdReview('/review src/index.ts', mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.promptUser).toHaveBeenCalled();

      // Wait for async error handler
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(mockContext.ui.showError).toHaveBeenCalledWith('Agent failed');
    });

    it('should handle non-Error exceptions', async () => {
      mockAgentRun.mockRejectedValue('String error');

      const result = await cmdReview('/review src/index.ts', mockContext);

      expect(result.handled).toBe(true);

      // Wait for async error handler
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(mockContext.ui.showError).toHaveBeenCalledWith('String error');
    });

    it('should include review criteria in prompt', async () => {
      await cmdReview('/review src/index.ts', mockContext);

      const callArg = mockAgentRun.mock.calls[0][0];
      expect(callArg).toContain('类型安全');
      expect(callArg).toContain('潜在 bug');
      expect(callArg).toContain('性能问题');
      expect(callArg).toContain('代码规范');
    });
  });

  describe('cmdFix', () => {
    it('should analyze and fix lint errors', async () => {
      const result = await cmdFix(mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.showSystemMessage).toHaveBeenCalledWith('Analyzing project for lint/type errors...');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('lint 错误'));
      expect(mockAgentRun).toHaveBeenCalledWith(expect.stringContaining('type-check'));
    });

    it('should handle agent errors gracefully', async () => {
      const error = new Error('Fix failed');
      mockAgentRun.mockRejectedValue(error);

      const result = await cmdFix(mockContext);

      expect(result.handled).toBe(true);
      expect(mockContext.ui.promptUser).toHaveBeenCalled();

      // Wait for async error handler
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(mockContext.ui.showError).toHaveBeenCalledWith('Fix failed');
    });

    it('should handle non-Error exceptions', async () => {
      mockAgentRun.mockRejectedValue({ code: 'CUSTOM_ERROR' });

      const result = await cmdFix(mockContext);

      expect(result.handled).toBe(true);

      // Wait for async error handler
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(mockContext.ui.showError).toHaveBeenCalledWith('[object Object]');
    });

    it('should include verification step in prompt', async () => {
      await cmdFix(mockContext);

      const callArg = mockAgentRun.mock.calls[0][0];
      expect(callArg).toContain('运行 lint');
      expect(callArg).toContain('逐个修复');
      expect(callArg).toContain('再次验证');
    });
  });
});
