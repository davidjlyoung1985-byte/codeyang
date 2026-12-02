/**
 * Tests for harness system commands
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdHarness } from './harness.js';
import type { CommandContext } from './types.js';

describe('cmdHarness', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let mockGetHarnessStatus: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockGetHarnessStatus = vi.fn();

    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {
        getHarnessStatus: mockGetHarnessStatus,
      },
      config: {},
    } as CommandContext;

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  it('should display harness status with all systems operational', () => {
    const mockStatus = {
      tracing: {
        enabled: true,
        recentTraces: 42,
        totalSpans: 150,
      },
      circuitBreakers: [
        {
          name: 'llm-client',
          state: 'CLOSED',
          failureRate: 0.02,
          totalCalls: 100,
          openCount: 0,
          isDegraded: false,
        },
        {
          name: 'file-system',
          state: 'CLOSED',
          failureRate: 0,
          totalCalls: 50,
          openCount: 0,
          isDegraded: false,
        },
      ],
      gateway: {
        totalRequests: 200,
        operations: 15,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);
    expect(mockGetHarnessStatus).toHaveBeenCalled();

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('Harness System Status');
    expect(allLogs).toContain('Tracing:');
    expect(allLogs).toContain('Enabled:');
    expect(allLogs).toContain('✓');
    expect(allLogs).toContain('Recent Traces:        42');
    expect(allLogs).toContain('Total Spans:          150');
    expect(allLogs).toContain('Circuit Breakers:');
    expect(allLogs).toContain('llm-client');
    expect(allLogs).toContain('CLOSED');
    expect(allLogs).toContain('Gateway Operations:');
    expect(allLogs).toContain('Total Requests:      200');
    expect(allLogs).toContain('Unique Operations:   15');

    expect(mockContext.ui.promptUser).toHaveBeenCalled();
  });

  it('should display degraded circuit breakers', () => {
    const mockStatus = {
      tracing: {
        enabled: true,
        recentTraces: 10,
        totalSpans: 50,
      },
      circuitBreakers: [
        {
          name: 'api-service',
          state: 'HALF_OPEN',
          failureRate: 0.5,
          totalCalls: 20,
          openCount: 5,
          isDegraded: true,
        },
      ],
      gateway: {
        totalRequests: 100,
        operations: 5,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('api-service');
    expect(allLogs).toContain('HALF_OPEN');
    expect(allLogs).toContain('[DEGRADED]');
    expect(allLogs).toContain('⚠');
    expect(allLogs).toMatch(/failRate:\s*50%/);
    expect(allLogs).toContain('open:5');
  });

  it('should display open circuit breakers', () => {
    const mockStatus = {
      tracing: {
        enabled: false,
        recentTraces: 0,
        totalSpans: 0,
      },
      circuitBreakers: [
        {
          name: 'failing-service',
          state: 'OPEN',
          failureRate: 0.95,
          totalCalls: 100,
          openCount: 10,
          isDegraded: false,
        },
      ],
      gateway: {
        totalRequests: 50,
        operations: 3,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('failing-service');
    expect(allLogs).toContain('OPEN');
    expect(allLogs).toContain('✗');
    expect(allLogs).toMatch(/failRate:\s*95%/);
  });

  it('should handle disabled tracing', () => {
    const mockStatus = {
      tracing: {
        enabled: false,
        recentTraces: 0,
        totalSpans: 0,
      },
      circuitBreakers: [],
      gateway: {
        totalRequests: 0,
        operations: 0,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toMatch(/Enabled:\s+✗/);
  });

  it('should handle multiple circuit breakers with different states', () => {
    const mockStatus = {
      tracing: {
        enabled: true,
        recentTraces: 5,
        totalSpans: 25,
      },
      circuitBreakers: [
        {
          name: 'healthy-service',
          state: 'CLOSED',
          failureRate: 0,
          totalCalls: 100,
          openCount: 0,
          isDegraded: false,
        },
        {
          name: 'degraded-srv',
          state: 'HALF_OPEN',
          failureRate: 0.3,
          totalCalls: 50,
          openCount: 2,
          isDegraded: true,
        },
        {
          name: 'failed-service',
          state: 'OPEN',
          failureRate: 0.8,
          totalCalls: 30,
          openCount: 8,
          isDegraded: false,
        },
      ],
      gateway: {
        totalRequests: 180,
        operations: 12,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');

    // Check all services are displayed
    expect(allLogs).toContain('healthy-service');
    expect(allLogs).toContain('degraded-srv');
    expect(allLogs).toContain('failed-service');

    // Check different state icons
    expect(allLogs).toContain('✓');
    expect(allLogs).toContain('⚠');
    expect(allLogs).toContain('✗');
  });

  it('should handle empty circuit breakers list', () => {
    const mockStatus = {
      tracing: {
        enabled: true,
        recentTraces: 1,
        totalSpans: 5,
      },
      circuitBreakers: [],
      gateway: {
        totalRequests: 10,
        operations: 2,
      },
    };

    mockGetHarnessStatus.mockReturnValue(mockStatus);

    const result = cmdHarness(mockContext);

    expect(result.handled).toBe(true);

    const allLogs = consoleLogSpy.mock.calls.map((call) => call[0]).join('\n');
    expect(allLogs).toContain('Circuit Breakers:');
    expect(allLogs).toContain('Gateway Operations:');
  });
});
