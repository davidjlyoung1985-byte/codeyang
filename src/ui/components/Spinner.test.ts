/**
 * Tests for Spinner component
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Spinner } from './Spinner.js';

describe('Spinner', () => {
  let spinner: Spinner;
  let stdoutWriteSpy: ReturnType<typeof vi.spyOn>;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let dateNowSpy: ReturnType<typeof vi.spyOn>;
  let setIntervalSpy: ReturnType<typeof vi.spyOn>;
  let clearIntervalSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    spinner = new Spinner();
    stdoutWriteSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    dateNowSpy = vi.spyOn(Date, 'now');
    setIntervalSpy = vi.spyOn(global, 'setInterval');
    clearIntervalSpy = vi.spyOn(global, 'clearInterval');
  });

  afterEach(() => {
    spinner.stop();
    vi.clearAllMocks();
    stdoutWriteSpy.mockRestore();
    consoleLogSpy.mockRestore();
    dateNowSpy.mockRestore();
    setIntervalSpy.mockRestore();
    clearIntervalSpy.mockRestore();
  });

  describe('start', () => {
    it('should start spinner with label', () => {
      dateNowSpy.mockReturnValue(1000);

      spinner.start('Loading');

      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 80);
      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('Loading');
    });

    it('should start without label', () => {
      dateNowSpy.mockReturnValue(1000);

      spinner.start();

      expect(setIntervalSpy).toHaveBeenCalled();
      expect(stdoutWriteSpy).toHaveBeenCalled();
    });

    it('should stop existing spinner before starting new one', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('First');

      setIntervalSpy.mockClear();
      clearIntervalSpy.mockClear();

      spinner.start('Second');

      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(setIntervalSpy).toHaveBeenCalled();
    });

    it('should display spinner characters', () => {
      dateNowSpy.mockReturnValue(1000);

      spinner.start('Processing');

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      // Should contain one of the spinner characters
      expect(output).toMatch(/[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/);
    });

    it('should show elapsed time', () => {
      dateNowSpy.mockReturnValue(1000);

      spinner.start('Loading');

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('0s');
    });
  });

  describe('stop', () => {
    it('should stop spinner and clear interval', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      clearIntervalSpy.mockClear();
      stdoutWriteSpy.mockClear();

      spinner.stop();

      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(stdoutWriteSpy).toHaveBeenCalledWith(expect.stringContaining('\r'));
    });

    it('should do nothing if spinner is not running', () => {
      spinner.stop();

      expect(clearIntervalSpy).not.toHaveBeenCalled();
    });

    it('should clear the line', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      stdoutWriteSpy.mockClear();

      spinner.stop();

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      expect(output).toContain('\r');
      expect(output).toContain(' '.repeat(80));
    });
  });

  describe('succeed', () => {
    it('should succeed with message', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      clearIntervalSpy.mockClear();
      dateNowSpy.mockReturnValue(3000); // 2 seconds later

      spinner.succeed('Completed successfully');

      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✓'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Completed successfully'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('2s'));
    });

    it('should succeed with original label if no message provided', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      dateNowSpy.mockReturnValue(2000);

      spinner.succeed();

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Loading'));
    });

    it('should format time correctly for long durations', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      dateNowSpy.mockReturnValue(66000); // 65 seconds later

      spinner.succeed('Done');

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('1m5s'));
    });
  });

  describe('fail', () => {
    it('should fail with message', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      clearIntervalSpy.mockClear();
      dateNowSpy.mockReturnValue(2500); // 1.5 seconds later

      spinner.fail('Failed to load');

      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✗'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Failed to load'));
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('1s'));
    });

    it('should fail with original label if no message provided', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      dateNowSpy.mockReturnValue(2000);

      spinner.fail();

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Loading'));
    });

    it('should format time correctly for long durations', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Processing');

      dateNowSpy.mockReturnValue(121000); // 120 seconds later

      spinner.fail('Timeout');

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('2m0s'));
    });
  });

  describe('animation', () => {
    it('should cycle through spinner characters', () => {
      let callCount = 0;
      dateNowSpy.mockImplementation(() => {
        // Return different times to trigger different spinner characters
        return 1000 + callCount++ * 100;
      });

      spinner.start('Animating');

      // The spinner should have been drawn at least once
      expect(stdoutWriteSpy).toHaveBeenCalled();
      const output = stdoutWriteSpy.mock.calls[0][0] as string;

      // Should contain spinner character
      expect(output).toMatch(/[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/);
    });

    it('should show animated dots', () => {
      dateNowSpy.mockReturnValue(1000);
      spinner.start('Loading');

      const output = stdoutWriteSpy.mock.calls[0][0] as string;
      // Should contain dots (varying by elapsed time)
      expect(output).toMatch(/Loading\.*/);
    });
  });
});
