/**
 * Tests for edit history commands: /undo, /redo, /history
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cmdUndo, cmdRedo, cmdHistory } from './edit.js';
import type { CommandContext } from './types.js';
import * as snapshot from '../utils/snapshot.js';

// Mock the snapshot module
vi.mock('../utils/snapshot.js', () => ({
  undo: vi.fn(),
  redo: vi.fn(),
  listSnapshots: vi.fn(),
}));

describe('Edit Commands', () => {
  let mockContext: CommandContext;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;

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
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    consoleLogSpy.mockRestore();
  });

  describe('cmdUndo', () => {
    it('should handle successful undo', async () => {
      vi.mocked(snapshot.undo).mockResolvedValue({
        ok: true,
        message: 'Reverted Write operation on test.txt',
        canRedo: true,
      });

      const result = await cmdUndo(mockContext);

      expect(result.handled).toBe(true);
      expect(snapshot.undo).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Reverted Write'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('use /redo'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle undo failure', async () => {
      vi.mocked(snapshot.undo).mockResolvedValue({
        ok: false,
        message: 'No snapshots to undo',
      });

      const result = await cmdUndo(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No snapshots'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle undo with no redo available', async () => {
      vi.mocked(snapshot.undo).mockResolvedValue({
        ok: true,
        message: 'Reverted operation',
        canRedo: false,
      });

      const result = await cmdUndo(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('use /redo'));
    });
  });

  describe('cmdRedo', () => {
    it('should handle successful redo', async () => {
      vi.mocked(snapshot.redo).mockResolvedValue({
        ok: true,
        message: 'Reapplied Write operation on test.txt',
      });

      const result = await cmdRedo(mockContext);

      expect(result.handled).toBe(true);
      expect(snapshot.redo).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Reapplied Write'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle redo failure', async () => {
      vi.mocked(snapshot.redo).mockResolvedValue({
        ok: false,
        message: 'No operations to redo',
      });

      const result = await cmdRedo(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No operations'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });
  });

  describe('cmdHistory', () => {
    it('should display snapshot history', async () => {
      const mockSnapshots = [
        {
          id: '1',
          timestamp: Date.now() - 10000,
          tool: 'Write',
          kind: 'write' as const,
          path: 'test1.txt',
          backupPath: '/backup/test1.txt',
        },
        {
          id: '2',
          timestamp: Date.now() - 5000,
          tool: 'Edit',
          kind: 'edit' as const,
          path: 'test2.txt',
          backupPath: '/backup/test2.txt',
        },
      ];

      vi.mocked(snapshot.listSnapshots).mockResolvedValue(mockSnapshots);

      const result = await cmdHistory(mockContext);

      expect(result.handled).toBe(true);
      expect(snapshot.listSnapshots).toHaveBeenCalledWith(20);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Recent changes'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Write'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('test1.txt'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should handle empty history', async () => {
      vi.mocked(snapshot.listSnapshots).mockResolvedValue([]);

      const result = await cmdHistory(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No snapshots recorded'));
      expect(mockContext.ui.promptUser).toHaveBeenCalled();
    });

    it('should mark non-restorable snapshots', async () => {
      const mockSnapshots = [
        {
          id: '1',
          timestamp: Date.now(),
          tool: 'Write',
          kind: 'write' as const,
          path: 'test.txt',
          backupPath: undefined, // Not restorable
        },
      ];

      vi.mocked(snapshot.listSnapshots).mockResolvedValue(mockSnapshots);

      const result = await cmdHistory(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('not restorable'));
    });

    it('should display move operations correctly', async () => {
      const mockSnapshots = [
        {
          id: '1',
          timestamp: Date.now(),
          tool: 'Move',
          kind: 'move' as const,
          path: 'old.txt',
          moveTo: 'new.txt',
          backupPath: undefined,
        },
      ];

      vi.mocked(snapshot.listSnapshots).mockResolvedValue(mockSnapshots);

      const result = await cmdHistory(mockContext);

      expect(result.handled).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('old.txt -> new.txt'));
    });
  });
});
