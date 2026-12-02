/**
 * Tests for MATLAB MCP server commands
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdMatlab } from './matlab.js';
import type { CommandContext } from './types.js';

// Mock the config module
vi.mock('../agent/config.js', () => ({
  saveMcpServers: vi.fn(),
  getMcpServers: vi.fn(),
}));

describe('cmdMatlab', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let mockGetMcpServers: ReturnType<typeof vi.fn>;
  let mockSaveMcpServers: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {},
      config: {},
    } as CommandContext;

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    // Get the mocked functions
    const configModule = await import('../agent/config.js');
    mockGetMcpServers = vi.mocked(configModule.getMcpServers);
    mockSaveMcpServers = vi.mocked(configModule.saveMcpServers);
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  it('should configure MATLAB MCP server when not already configured', async () => {
    const servers = {};
    mockGetMcpServers.mockReturnValue(servers);
    mockSaveMcpServers.mockResolvedValue(undefined);

    const result = await cmdMatlab(mockContext);

    expect(result.handled).toBe(true);
    expect(mockGetMcpServers).toHaveBeenCalled();
    expect(mockSaveMcpServers).toHaveBeenCalledWith({
      matlab: {
        command: 'npx',
        args: ['tsx', 'mcp-servers/matlab/server.ts'],
      },
    });
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('MATLAB MCP server configured'));
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Restart CodeYang'));
    expect(mockContext.ui.promptUser).toHaveBeenCalled();
  });

  it('should detect when MATLAB MCP server is already configured', async () => {
    const servers = {
      matlab: {
        command: 'npx',
        args: ['tsx', 'mcp-servers/matlab/server.ts'],
      },
    };
    mockGetMcpServers.mockReturnValue(servers);

    const result = await cmdMatlab(mockContext);

    expect(result.handled).toBe(true);
    expect(mockGetMcpServers).toHaveBeenCalled();
    expect(mockSaveMcpServers).not.toHaveBeenCalled();
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('already configured'));
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Restart CodeYang'));
    expect(mockContext.ui.promptUser).toHaveBeenCalled();
  });

  it('should not modify other existing MCP servers', async () => {
    const servers = {
      other: {
        command: 'other-command',
        args: ['arg1'],
      },
    };
    mockGetMcpServers.mockReturnValue(servers);
    mockSaveMcpServers.mockResolvedValue(undefined);

    await cmdMatlab(mockContext);

    expect(mockSaveMcpServers).toHaveBeenCalledWith({
      other: {
        command: 'other-command',
        args: ['arg1'],
      },
      matlab: {
        command: 'npx',
        args: ['tsx', 'mcp-servers/matlab/server.ts'],
      },
    });
  });
});
