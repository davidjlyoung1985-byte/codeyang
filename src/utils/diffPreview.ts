/**
 * Generate colored unified diff output for file changes
 */

import { createTwoFilesPatch } from 'diff';
import picocolors from 'picocolors';

const c = picocolors;

export function generateDiffPreview(filePath: string, oldContent: string, newContent: string): string {
  if (oldContent === newContent) {
    return c.dim('No changes');
  }

  // Generate unified diff using the 'diff' library
  const patch = createTwoFilesPatch(filePath, filePath, oldContent, newContent, 'original', 'modified', { context: 3 });

  // Colorize the diff output
  const lines = patch.split('\n');
  const colorized = lines.map((line) => {
    if (line.startsWith('---') || line.startsWith('+++')) {
      return c.bold(c.yellow(line));
    } else if (line.startsWith('@@')) {
      return c.cyan(line);
    } else if (line.startsWith('+')) {
      return c.green(line);
    } else if (line.startsWith('-')) {
      return c.red(line);
    } else {
      return c.dim(line);
    }
  });

  return colorized.join('\n');
}

/**
 * Display diff preview and ask for confirmation
 */
export function showDiffPreview(filePath: string, oldContent: string, newContent: string): void {
  console.log('\n' + c.bold(c.magenta('📝 Preview of changes:')) + '\n');
  const diff = generateDiffPreview(filePath, oldContent, newContent);
  console.log(diff);
  console.log('');
}
