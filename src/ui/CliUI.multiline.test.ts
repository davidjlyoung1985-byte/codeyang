import { describe, test, expect, beforeEach } from 'vitest';
import { CliUI } from './CliUI.js';

describe('CliUI - Multiline Input', () => {
  let ui: CliUI;
  let capturedInput: string[] = [];

  beforeEach(() => {
    ui = new CliUI();
    capturedInput = [];
    ui.setInputHandler((input) => {
      capturedInput.push(input);
    });
  });

  test('should handle single line input normally', () => {
    // Simulate single line input
    const line = 'Hello World';
    // @ts-expect-error - accessing private rl for testing
    ui['rl'].emit('line', line);

    expect(capturedInput).toHaveLength(1);
    expect(capturedInput[0]).toBe('Hello World');
  });

  test('should handle backslash continuation', () => {
    // @ts-expect-error - accessing private rl for testing
    const rl = ui['rl'];

    // First line with backslash
    rl.emit('line', 'First line \\');
    expect(capturedInput).toHaveLength(0); // Not submitted yet

    // Second line completes input
    rl.emit('line', 'Second line');
    expect(capturedInput).toHaveLength(1);
    expect(capturedInput[0]).toBe('First line \nSecond line');
  });

  test('should handle multiple backslash continuations', () => {
    // @ts-expect-error - accessing private rl for testing
    const rl = ui['rl'];

    rl.emit('line', 'Line 1 \\');
    rl.emit('line', 'Line 2 \\');
    rl.emit('line', 'Line 3 \\');
    rl.emit('line', 'Line 4');

    expect(capturedInput).toHaveLength(1);
    expect(capturedInput[0]).toBe('Line 1 \nLine 2 \nLine 3 \nLine 4');
  });

  test('should reset multiline buffer after completion', () => {
    // @ts-expect-error - accessing private rl for testing
    const rl = ui['rl'];

    // First multiline input
    rl.emit('line', 'First \\');
    rl.emit('line', 'input');
    expect(capturedInput).toHaveLength(1);

    // Second single line input should work normally
    rl.emit('line', 'Second input');
    expect(capturedInput).toHaveLength(2);
    expect(capturedInput[1]).toBe('Second input');
  });

  test('should handle empty lines in multiline mode', () => {
    // @ts-expect-error - accessing private rl for testing
    const rl = ui['rl'];

    rl.emit('line', 'Line 1 \\');
    rl.emit('line', '\\'); // Empty line with continuation
    rl.emit('line', 'Line 2');

    expect(capturedInput).toHaveLength(1);
    expect(capturedInput[0]).toBe('Line 1 \n\nLine 2');
  });

  test('should clear multiline buffer on close', () => {
    // @ts-expect-error - accessing private rl for testing
    const rl = ui['rl'];

    rl.emit('line', 'Incomplete \\');
    // @ts-expect-error - check private state
    expect(ui['inMultilineMode']).toBe(true);

    rl.emit('close');
    // @ts-expect-error - check private state
    expect(ui['inMultilineMode']).toBe(false);
    // @ts-expect-error - check private state
    expect(ui['multilineBuffer']).toEqual([]);
  });
});
