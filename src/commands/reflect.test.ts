/**
 * Tests for reflexion system commands
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdReflect } from './reflect.js';
import type { CommandContext } from './types.js';

describe('cmdReflect', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let mockReflexionEngine: {
    getRecentExecutions: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    shouldReflect: ReturnType<typeof vi.fn>;
    getLearnedPatterns: ReturnType<typeof vi.fn>;
    clearHistory: ReturnType<typeof vi.fn>;
    reflect: ReturnType<typeof vi.fn>;
    listReflections: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockReflexionEngine = {
      getRecentExecutions: vi.fn(),
      getStats: vi.fn(),
      shouldReflect: vi.fn(),
      getLearnedPatterns: vi.fn(),
      clearHistory: vi.fn(),
      reflect: vi.fn(),
      listReflections: vi.fn(),
    };

    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {
        getReflexionEngine: vi.fn().mockReturnValue(mockReflexionEngine),
      },
      config: {},
    } as CommandContext;

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  describe('status subcommand (default)', () => {
    it('should show status with recent executions', async () => {
      const mockExecutions = [
        {
          task: 'test-task',
          success: true,
          durationMs: 150,
          toolCalls: [{ name: 'Read', input: {} }],
          errorMessage: null,
        },
        {
          task: 'failed-task',
          success: false,
          durationMs: 2500,
          toolCalls: [{ name: 'Write', input: {} }],
          errorMessage: 'File not found',
        },
      ];

      const mockStats = {
        total: 10,
        successful: 8,
        failed: 2,
        successRate: 0.8,
        avgDurationMs: 300,
      };

      mockReflexionEngine.getRecentExecutions.mockReturnValue(mockExecutions);
      mockReflexionEngine.getStats.mockReturnValue(mockStats);
      mockReflexionEngine.shouldReflect.mockReturnValue(false);

      const result = await cmdReflect('/reflect', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getRecentExecutions).toHaveBeenCalledWith(5);

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Reflexion Status');
      expect(allLogs).toContain('Recent executions (2)');
      expect(allLogs).toContain('Read');
      expect(allLogs).toContain('150ms');
      expect(allLogs).toContain('Write');
      expect(allLogs).toContain('2.5s');
      expect(allLogs).toContain('Total executions: 10');
      expect(allLogs).toContain('Success: 8');
      expect(allLogs).toContain('Failed: 2');
      expect(allLogs).toContain('Success rate: 80.0%');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should show warning when reflection is recommended', async () => {
      mockReflexionEngine.getRecentExecutions.mockReturnValue([
        { task: 'test', success: false, durationMs: 100, toolCalls: [], errorMessage: 'Error' },
      ]);
      mockReflexionEngine.getStats.mockReturnValue({
        total: 5,
        successful: 2,
        failed: 3,
        successRate: 0.4,
        avgDurationMs: 200,
      });
      mockReflexionEngine.shouldReflect.mockReturnValue(true);

      const result = await cmdReflect('/reflect status', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Consecutive failures detected');
      expect(allLogs).toContain('Run /reflect run');
    });

    it('should handle empty execution history', async () => {
      mockReflexionEngine.getRecentExecutions.mockReturnValue([]);

      const result = await cmdReflect('/reflect', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('No recent executions');
    });
  });

  describe('stats subcommand', () => {
    it('should display detailed statistics', async () => {
      const mockStats = {
        total: 100,
        successful: 85,
        failed: 15,
        successRate: 0.85,
        avgDurationMs: 450,
      };

      mockReflexionEngine.getStats.mockReturnValue(mockStats);

      const result = await cmdReflect('/reflect stats', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getStats).toHaveBeenCalled();

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Reflexion Statistics');
      expect(allLogs).toContain('Total Executions:      100');
      expect(allLogs).toContain('Successful:            85');
      expect(allLogs).toContain('Failed:                15');
      expect(allLogs).toContain('Success Rate:          85.0%');
      expect(allLogs).toContain('Avg Duration:          450ms');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });
  });

  describe('history subcommand', () => {
    it('should show execution history with default count', async () => {
      const mockExecutions = [
        {
          task: 'task1',
          success: true,
          durationMs: 100,
          toolCalls: [{ name: 'Read' }],
          errorMessage: null,
        },
        {
          task: 'task2',
          success: false,
          durationMs: 1500,
          toolCalls: [{ name: 'Write' }],
          errorMessage: 'Permission denied',
        },
      ];

      mockReflexionEngine.getRecentExecutions.mockReturnValue(mockExecutions);

      const result = await cmdReflect('/reflect history', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getRecentExecutions).toHaveBeenCalledWith(10);

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Execution History (last 10)');
      expect(allLogs).toContain('1.');
      expect(allLogs).toContain('✓');
      expect(allLogs).toContain('Read');
      expect(allLogs).toContain('100ms');
      expect(allLogs).toContain('2.');
      expect(allLogs).toContain('✗');
      expect(allLogs).toContain('Write');
      expect(allLogs).toContain('1.5s');
      expect(allLogs).toContain('Error: Permission denied');
    });

    it('should respect custom count parameter', async () => {
      mockReflexionEngine.getRecentExecutions.mockReturnValue([]);

      const result = await cmdReflect('/reflect history 20', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getRecentExecutions).toHaveBeenCalledWith(20);
    });

    it('should handle empty history', async () => {
      mockReflexionEngine.getRecentExecutions.mockReturnValue([]);

      const result = await cmdReflect('/reflect history', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('No executions yet');
    });
  });

  describe('learned subcommand', () => {
    it('should show learned patterns', async () => {
      const mockPatterns = [
        { pattern: 'Always validate input', confidence: 0.9 },
        { pattern: 'Retry on timeout', confidence: 0.85 },
      ];

      mockReflexionEngine.getLearnedPatterns.mockResolvedValue(mockPatterns);

      const result = await cmdReflect('/reflect learned', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getLearnedPatterns).toHaveBeenCalledWith(5);

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Learned Patterns (top 5)');
    });

    it('should handle no learned patterns', async () => {
      mockReflexionEngine.getLearnedPatterns.mockResolvedValue(null);

      const result = await cmdReflect('/reflect learned', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('No learned patterns yet');
    });

    it('should respect custom count parameter', async () => {
      mockReflexionEngine.getLearnedPatterns.mockResolvedValue([]);

      const result = await cmdReflect('/reflect learned 10', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.getLearnedPatterns).toHaveBeenCalledWith(10);
    });

    it('should handle errors gracefully', async () => {
      mockReflexionEngine.getLearnedPatterns.mockRejectedValue(new Error('Database error'));

      const result = await cmdReflect('/reflect learned', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('No learned patterns yet');
    });
  });

  describe('clear subcommand', () => {
    it('should clear execution history', async () => {
      mockReflexionEngine.clearHistory.mockReturnValue(undefined);

      const result = await cmdReflect('/reflect clear', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.clearHistory).toHaveBeenCalled();

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Execution history cleared');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });
  });

  describe('run subcommand', () => {
    it('should trigger reflection', async () => {
      mockReflexionEngine.reflect.mockResolvedValue({
        insights: ['Insight 1', 'Insight 2'],
        recommendations: ['Recommendation 1'],
      });

      const result = await cmdReflect('/reflect run', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.reflect).toHaveBeenCalled();

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Running reflection');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle reflection errors', async () => {
      mockReflexionEngine.reflect.mockRejectedValue(new Error('Reflection failed'));

      const result = await cmdReflect('/reflect run', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Reflection failed');
    });
  });

  describe('list subcommand', () => {
    it('should list all saved reflections', async () => {
      const mockReflections = [
        { id: '1', timestamp: Date.now(), summary: 'Reflection 1' },
        { id: '2', timestamp: Date.now() - 10000, summary: 'Reflection 2' },
      ];

      mockReflexionEngine.listReflections.mockResolvedValue(mockReflections);

      const result = await cmdReflect('/reflect list', mockContext);

      expect(result.handled).toBe(true);
      expect(mockReflexionEngine.listReflections).toHaveBeenCalled();

      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Saved Reflections');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle empty reflection list', async () => {
      mockReflexionEngine.listReflections.mockResolvedValue([]);

      const result = await cmdReflect('/reflect list', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('No saved reflections');
    });
  });

  describe('unknown subcommand', () => {
    it('should show usage for unknown subcommand', async () => {
      const result = await cmdReflect('/reflect unknown', mockContext);

      expect(result.handled).toBe(true);
      const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
      expect(allLogs).toContain('Usage:');
      expect(allLogs).toContain('/reflect');
      expect(allLogs).toContain('/reflect stats');
      expect(allLogs).toContain('/reflect history');
      expect(allLogs).toContain('/reflect learned');
      expect(allLogs).toContain('/reflect list');
      expect(allLogs).toContain('/reflect run');
      expect(allLogs).toContain('/reflect clear');
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });
  });
});
