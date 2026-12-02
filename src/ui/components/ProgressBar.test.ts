/**
 * Tests for ProgressBar component
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProgressBar } from './ProgressBar.js';

describe('ProgressBar', () => {
  let progressBar: ProgressBar;
  let stdoutWriteSpy: ReturnType<typeof vi.spyOn>;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let dateNowSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    progressBar = new ProgressBar();
    stdoutWriteSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    dateNowSpy = vi.spyOn(Date, 'now');
  });

  afterEach(() => {
    vi.clearAllMocks();
    stdoutWriteSpy.mockRestore();
    consoleLogSpy.mockRestore();
    dateNowSpy.mockRestore();
  });

  describe('start', () => {
    it('should initialize and draw progress bar', () => {
      dateNowSpy.mockReturnValue(1000);

      progressBar.start('Loading', 100);

      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('Loading');
      expect(output).toContain('0%');
      expect(output).toContain('0/100');
    });

    it('should use default total of 100', () => {
      dateNowSpy.mockReturnValue(1000);

      progressBar.start('Processing');

      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('0/100');
    });
  });

  describe('update', () => {
    it('should update progress', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      dateNowSpy.mockReturnValue(1200); // 200ms later

      progressBar.update(50);

      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('50%');
      expect(output).toContain('50/100');
    });

    it('should throttle updates within 100ms', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      // First update - should work since lastDraw was 0
      dateNowSpy.mockReturnValue(1100);
      progressBar.update(25);

      const afterFirstUpdate = stdoutWriteSpy.mock.calls.length;

      // Second update within 100ms - should be throttled
      dateNowSpy.mockReturnValue(1150);
      progressBar.update(30);

      // Should not have made additional calls due to throttling
      expect(stdoutWriteSpy.mock.calls.length).toBe(afterFirstUpdate);

      // Third update beyond 100ms - should work
      dateNowSpy.mockReturnValue(1250);
      progressBar.update(50);

      // Should have made a new call now
      expect(stdoutWriteSpy.mock.calls.length).toBeGreaterThan(afterFirstUpdate);
    });

    it('should cap progress at total', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      dateNowSpy.mockReturnValue(1200);

      progressBar.update(150); // Over the total

      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('100%');
      expect(output).toContain('100/100');
    });

    it('should format elapsed time correctly', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      dateNowSpy.mockReturnValue(66000); // 65 seconds later

      progressBar.update(50);

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('1m5s');
    });
  });

  describe('complete', () => {
    it('should complete with 100% and show message', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      dateNowSpy.mockReturnValue(2000);

      progressBar.complete('Done!');

      // Should write final progress and newline
      expect(stdoutWriteSpy).toHaveBeenCalledWith(expect.stringContaining('100%'));
      expect(stdoutWriteSpy).toHaveBeenCalledWith('\n');
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✓'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Done!'));
    });

    it('should complete without message', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      consoleLogSpy.mockClear();

      progressBar.complete();

      expect(stdoutWriteSpy).toHaveBeenCalledWith('\n');
      expect(consoleLogSpy).not.toHaveBeenCalled();
    });
  });

  describe('fail', () => {
    it('should show failure message', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();

      progressBar.fail('Failed to load');

      expect(stdoutWriteSpy).toHaveBeenCalledWith('\n');
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✗'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Failed to load'));
    });

    it('should fail without message', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();
      consoleLogSpy.mockClear();

      progressBar.fail();

      expect(stdoutWriteSpy).toHaveBeenCalledWith('\n');
      expect(consoleLogSpy).not.toHaveBeenCalled();
    });
  });

  describe('stop', () => {
    it('should write newline', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Loading', 100);

      stdoutWriteSpy.mockClear();

      progressBar.stop();

      expect(stdoutWriteSpy).toHaveBeenCalledWith('\n');
    });
  });

  describe('progress bar rendering', () => {
    it('should render empty bar at 0%', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Test', 100);

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('░'.repeat(30)); // All empty
    });

    it('should render half-filled bar at 50%', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Test', 100);

      stdoutWriteSpy.mockClear();
      dateNowSpy.mockReturnValue(1200);

      progressBar.update(50);

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('█'.repeat(15)); // Half filled
    });

    it('should handle zero total gracefully', () => {
      dateNowSpy.mockReturnValue(1000);
      progressBar.start('Test', 0);

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('0%');
    });
  });
});
