/**
 * Tests for diagnostics command
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdDiagnostics } from './diagnostics.js';
import type { CommandContext } from './types.js';
import { SelfDiagnostic } from '../diagnostics/index.js';

// Mock the diagnostics module
vi.mock('../diagnostics/index.js', () => ({
  SelfDiagnostic: vi.fn(),
}));

describe('cmdDiagnostics', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let mockRunHealthCheck: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {},
      config: {},
    } as CommandContext;

    mockRunHealthCheck = vi.fn();
    vi.mocked(SelfDiagnostic).mockImplementation(
      () =>
        ({
          runHealthCheck: mockRunHealthCheck,
        }) as unknown as SelfDiagnostic,
    );

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  it('should run health check and display healthy report', async () => {
    const mockReport = {
      timestamp: Date.now(),
      overall: 'healthy' as const,
      summary: {
        total: 10,
        passed: 10,
        warned: 0,
        failed: 0,
      },
      environment: [{ name: 'Node Version', status: 'pass' as const, message: 'v18.0.0' }],
      llm: [{ name: 'API Key', status: 'pass' as const, message: 'Configured' }],
      tools: [{ name: 'Git', status: 'pass' as const, message: 'Available' }],
      filesystem: [{ name: 'Write Permission', status: 'pass' as const, message: 'OK' }],
      network: [{ name: 'Internet', status: 'pass' as const, message: 'Connected' }],
    };

    mockRunHealthCheck.mockResolvedValue(mockReport);

    const result = await cmdDiagnostics(mockContext);

    expect(result.handled).toBe(true);
    expect(mockRunHealthCheck).toHaveBeenCalled();
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Health Check Report'));
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('HEALTHY'));
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Total Checks: 10'));
    expect(mockContext.ui.promptUser).toHaveBeenCalled();
  });

  it('should display degraded status with warnings', async () => {
    const mockReport = {
      timestamp: Date.now(),
      overall: 'degraded' as const,
      summary: {
        total: 10,
        passed: 8,
        warned: 2,
        failed: 0,
      },
      environment: [
        { name: 'Memory', status: 'warn' as const, message: 'High usage', suggestion: 'Consider restarting' },
      ],
      llm: [],
      tools: [],
      filesystem: [],
      network: [{ name: 'Latency', status: 'warn' as const, message: 'Slow connection' }],
    };

    mockRunHealthCheck.mockResolvedValue(mockReport);

    const result = await cmdDiagnostics(mockContext);

    expect(result.handled).toBe(true);

    // Check that console.log was called with specific content (picocolors adds ANSI codes)
    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('DEGRADED');
    expect(allLogs).toMatch(/Warnings.*2/);
    expect(allLogs).toContain('Consider restarting');
  });

  it('should display unhealthy status with failures', async () => {
    const mockReport = {
      timestamp: Date.now(),
      overall: 'unhealthy' as const,
      summary: {
        total: 10,
        passed: 7,
        warned: 1,
        failed: 2,
      },
      environment: [],
      llm: [{ name: 'API Key', status: 'fail' as const, message: 'Missing', suggestion: 'Set ANTHROPIC_API_KEY' }],
      tools: [],
      filesystem: [{ name: 'Disk Space', status: 'fail' as const, message: 'Full' }],
      network: [],
    };

    mockRunHealthCheck.mockResolvedValue(mockReport);

    const result = await cmdDiagnostics(mockContext);

    expect(result.handled).toBe(true);

    // Check that console.log was called with specific content
    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('UNHEALTHY');
    expect(allLogs).toMatch(/Failed.*2/);
    expect(allLogs).toContain('Set ANTHROPIC_API_KEY');
  });

  it('should handle empty categories', async () => {
    const mockReport = {
      timestamp: Date.now(),
      overall: 'healthy' as const,
      summary: {
        total: 1,
        passed: 1,
        warned: 0,
        failed: 0,
      },
      environment: [{ name: 'Node', status: 'pass' as const, message: 'OK' }],
      llm: [],
      tools: [],
      filesystem: [],
      network: [],
    };

    mockRunHealthCheck.mockResolvedValue(mockReport);

    const result = await cmdDiagnostics(mockContext);

    expect(result.handled).toBe(true);
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Environment'));
    // Empty categories should not be displayed
    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('Environment');
  });

  it('should format timestamp correctly', async () => {
    const testTimestamp = new Date('2024-01-01T12:00:00Z').getTime();
    const mockReport = {
      timestamp: testTimestamp,
      overall: 'healthy' as const,
      summary: {
        total: 1,
        passed: 1,
        warned: 0,
        failed: 0,
      },
      environment: [],
      llm: [],
      tools: [],
      filesystem: [],
      network: [],
    };

    mockRunHealthCheck.mockResolvedValue(mockReport);

    const result = await cmdDiagnostics(mockContext);

    expect(result.handled).toBe(true);
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Timestamp:'));
  });
});
