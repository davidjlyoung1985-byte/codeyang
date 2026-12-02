/**
 * Tests for recovery system commands
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdRecovery } from './recovery.js';
import type { CommandContext } from './types.js';

describe('cmdRecovery', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let mockRecoveryIntegration: {
    listRecoverableCheckpoints: ReturnType<typeof vi.fn>;
    restoreFromCheckpoint: ReturnType<typeof vi.fn>;
    createCheckpoint: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockRecoveryIntegration = {
      listRecoverableCheckpoints: vi.fn(),
      restoreFromCheckpoint: vi.fn(),
      createCheckpoint: vi.fn(),
    };

    mockContext = {
      ui: {
        promptUser: vi.fn(),
        showError: vi.fn(),
        showSystemMessage: vi.fn(),
      },
      agent: {},
      config: {},
      recoveryIntegration: mockRecoveryIntegration,
    } as CommandContext;

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  it('should show warning when recovery system is not initialized', async () => {
    mockContext.recoveryIntegration = undefined;

    const result = await cmdRecovery('/recovery', mockContext);

    expect(result.handled).toBe(true);
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('not initialized'));
    expect(mockContext.ui.promptUser).toHaveBeenCalled();
  });

  describe('list subcommand', () => {
    it('should list available checkpoints', async () => {
      const mockCheckpoints = [
        { id: 'cp1', timestamp: Date.now() - 10000 },
        { id: 'cp2', timestamp: Date.now() - 5000 },
      ];
      mockRecoveryIntegration.listRecoverableCheckpoints.mockResolvedValue(mockCheckpoints);

      const result = await cmdRecovery('/recovery list', mockContext);

      expect(result.handled).toBe(true);
      expect(mockRecoveryIntegration.listRecoverableCheckpoints).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Available Checkpoints'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('cp1'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('cp2'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle empty checkpoint list', async () => {
      mockRecoveryIntegration.listRecoverableCheckpoints.mockResolvedValue([]);

      const result = await cmdRecovery('/recovery', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No checkpoints available'));
    });
  });

  describe('restore subcommand', () => {
    it('should restore from checkpoint successfully', async () => {
      mockRecoveryIntegration.restoreFromCheckpoint.mockResolvedValue(undefined);

      const result = await cmdRecovery('/recovery restore cp1', mockContext);

      expect(result.handled).toBe(true);
      expect(mockRecoveryIntegration.restoreFromCheckpoint).toHaveBeenCalledWith('cp1');
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Restored from checkpoint'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('cp1'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle restore failure', async () => {
      mockRecoveryIntegration.restoreFromCheckpoint.mockRejectedValue(new Error('Checkpoint not found'));

      const result = await cmdRecovery('/recovery restore invalid', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Failed to restore'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Checkpoint not found'));
    });

    it('should show usage when checkpoint ID is missing', async () => {
      const result = await cmdRecovery('/recovery restore', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Usage:'));
      expect(mockRecoveryIntegration.restoreFromCheckpoint).not.toHaveBeenCalled();
    });

    it('should handle non-Error exceptions', async () => {
      mockRecoveryIntegration.restoreFromCheckpoint.mockRejectedValue('String error');

      const result = await cmdRecovery('/recovery restore cp1', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('String error'));
    });
  });

  describe('save subcommand', () => {
    it('should create checkpoint successfully', async () => {
      mockRecoveryIntegration.createCheckpoint.mockResolvedValue('cp-new-123');

      const result = await cmdRecovery('/recovery save', mockContext);

      expect(result.handled).toBe(true);
      expect(mockRecoveryIntegration.createCheckpoint).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Checkpoint saved'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('cp-new-123'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle save failure', async () => {
      mockRecoveryIntegration.createCheckpoint.mockRejectedValue(new Error('Disk full'));

      const result = await cmdRecovery('/recovery save', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Failed to save'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Disk full'));
    });

    it('should handle non-Error exceptions', async () => {
      mockRecoveryIntegration.createCheckpoint.mockRejectedValue({ code: 'ERROR' });

      const result = await cmdRecovery('/recovery save', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('[object Object]'));
    });
  });

  describe('unknown subcommand', () => {
    it('should show usage for unknown subcommand', async () => {
      const result = await cmdRecovery('/recovery unknown', mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Usage:'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('/recovery list'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('/recovery save'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('/recovery restore'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });
  });
});
