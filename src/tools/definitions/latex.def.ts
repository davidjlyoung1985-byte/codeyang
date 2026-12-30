import type { ToolDefinition } from '../../types.js';
import { executeLatex } from '../LaTeXTool.js';
import { optionalString, optionalNumber } from '../validate.js';

export const definitions: ToolDefinition[] = [
  {
    name: 'LaTeXCompile',
    description:
      'Compile a LaTeX document or snippet to PDF with a local TeX engine (xelatex/lualatex/pdflatex). ' +
      'Pass either `content` (LaTeX source; wrapped in a minimal article document when it has no \\documentclass) ' +
      'or `filePath` (an existing .tex file). Requires MiKTeX or TeX Live on PATH.',
    parameters: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'LaTeX source. Wrapped in a minimal article document if it has no \\documentclass.',
        },
        filePath: {
          type: 'string',
          description: 'Path to an existing .tex file to compile.',
        },
        outputPath: {
          type: 'string',
          description:
            'Output PDF path (default: <input>.pdf next to the .tex file, or ./latex-output.pdf for content).',
        },
        engine: {
          type: 'string',
          enum: ['auto', 'xelatex', 'lualatex', 'pdflatex'],
          description: 'TeX engine (default: auto — prefers xelatex for Unicode/CJK).',
        },
        passes: {
          type: 'number',
          description: 'Number of compilation passes, 1-3 (default: 1). Use 2+ for cross-references or a TOC.',
        },
      },
    },
    execute: async (args) => {
      const content = optionalString(args, 'content');
      const filePath = optionalString(args, 'filePath');
      const outputPath = optionalString(args, 'outputPath');
      const engine = optionalString(args, 'engine');
      const passes = optionalNumber(args, 'passes');
      return executeLatex({ content, filePath, outputPath, engine, passes });
    },
  },
];
