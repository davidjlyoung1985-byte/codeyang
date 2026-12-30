import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execa } from 'execa';

vi.mock('execa');

import { executeLatex } from './LaTeXTool.js';

type ExecaCall = (cmd: string, args: readonly string[], options?: { cwd?: string }) => Promise<unknown>;

function setExeca(fn: ExecaCall): void {
  (vi.mocked(execa) as unknown as { mockImplementation: (f: ExecaCall) => void }).mockImplementation(fn);
}

function versionOk(): { exitCode: number; stdout: string; stderr: string } {
  return { exitCode: 0, stdout: 'engine 1.0', stderr: '' };
}

const tempDirs: string[] = [];
function makeTmp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
  vi.clearAllMocks();
});

/** Fake TeX engine: answers `--version`, optionally writes a .log and a .pdf. */
function fakeEngine(
  onCompile?: (
    args: readonly string[],
    cwd: string | undefined,
  ) => { exitCode: number; log?: string; skipPdf?: boolean },
): ExecaCall {
  return async (_cmd, args, options) => {
    if (args.includes('--version')) return versionOk();
    const outIdx = args.indexOf('-output-directory');
    const outDir = outIdx >= 0 ? String(args[outIdx + 1] ?? '') : '';
    const texArg = String(args[args.length - 1] ?? '');
    const job = (texArg.split(/[\\/]/).pop() ?? 'main').replace(/\.tex$/, '');
    const outcome = onCompile ? onCompile(args, options?.cwd) : { exitCode: 0 };
    if (outcome.log !== undefined) {
      writeFileSync(join(outDir, `${job}.log`), outcome.log, 'utf-8');
    }
    if (outcome.exitCode === 0 && !outcome.skipPdf) {
      writeFileSync(join(outDir, `${job}.pdf`), '%PDF-1.4\n');
    }
    return { exitCode: outcome.exitCode, stdout: '', stderr: '' };
  };
}

describe('LaTeXTool', () => {
  it('rejects calls with neither content nor filePath', async () => {
    const result = await executeLatex({});
    expect(result).toContain('provide LaTeX source via `content`');
    expect(execa).not.toHaveBeenCalled();
  });

  it('rejects unknown engines', async () => {
    const result = await executeLatex({ content: 'x', engine: 'latexmk' });
    expect(result).toContain('unsupported engine');
    expect(execa).not.toHaveBeenCalled();
  });

  it('returns an installation hint when no TeX engine is available', async () => {
    setExeca(async () => {
      const err = Object.assign(new Error('spawn xelatex ENOENT'), { code: 'ENOENT' });
      throw err;
    });

    const result = await executeLatex({ content: 'x^2' });
    expect(result).toContain('no usable LaTeX engine found');
    expect(result).toContain('MiKTeX');
    expect(result).toContain('TeX Live');
  });

  it('compiles content and writes the PDF to outputPath', async () => {
    const outDir = makeTmp('latex-out-');
    const outputPath = join(outDir, 'result.pdf');
    let compiledTex = '';

    setExeca(
      fakeEngine((args, cwd) => {
        if (cwd) compiledTex = readFileSync(join(cwd, 'main.tex'), 'utf-8');
        expect(args).toContain('-halt-on-error');
        return { exitCode: 0 };
      }),
    );

    const result = await executeLatex({ content: 'E = mc^2', outputPath });

    expect(result).toContain('LaTeX compilation succeeded.');
    expect(result).toContain('Engine: xelatex');
    expect(result).toContain(`Output: ${outputPath}`);
    expect(existsSync(outputPath)).toBe(true);
    expect(readFileSync(outputPath, 'utf-8')).toContain('%PDF');
    // Minimal wrapper is added when the snippet has no \documentclass
    expect(compiledTex).toContain('\\documentclass{article}');
    expect(compiledTex).toContain('\\begin{document}');
    expect(compiledTex).toContain('E = mc^2');
  });

  it('does not wrap content that already has a \\documentclass', async () => {
    const outDir = makeTmp('latex-out-');
    const outputPath = join(outDir, 'full.pdf');
    let compiledTex = '';
    const fullDoc = '\\documentclass{book}\n\\begin{document}\nHi\n\\end{document}\n';

    setExeca(
      fakeEngine((_args, cwd) => {
        if (cwd) compiledTex = readFileSync(join(cwd, 'main.tex'), 'utf-8');
        return { exitCode: 0 };
      }),
    );

    const result = await executeLatex({ content: fullDoc, outputPath });

    expect(result).toContain('succeeded');
    expect(compiledTex).toBe(fullDoc);
  });

  it('compiles a .tex file and defaults the PDF next to it', async () => {
    const work = makeTmp('latex-src-');
    const texPath = join(work, 'paper.tex');
    writeFileSync(texPath, '\\documentclass{article}\\begin{document}x\\end{document}', 'utf-8');

    setExeca(fakeEngine());

    const result = await executeLatex({ filePath: texPath });

    expect(result).toContain('LaTeX compilation succeeded.');
    expect(result).toContain(`Output: ${join(work, 'paper.pdf')}`);
    expect(existsSync(join(work, 'paper.pdf'))).toBe(true);
  });

  it('reports missing input files', async () => {
    const work = makeTmp('latex-missing-');
    setExeca(fakeEngine());

    const result = await executeLatex({ filePath: join(work, 'nope.tex') });
    expect(result).toContain('input file not found');
  });

  it('surfaces TeX log errors on compilation failure', async () => {
    setExeca(
      fakeEngine(() => ({
        exitCode: 1,
        log: 'This is XeTeX\n! Undefined control sequence.\nl.12 \\foo\n? \n',
      })),
    );

    const result = await executeLatex({ content: '\\foo' });

    expect(result).toContain('LaTeX compilation failed');
    expect(result).toContain('exit code 1');
    expect(result).toContain('Undefined control sequence');
  });

  it('fails when the engine exits 0 but produces no PDF', async () => {
    setExeca(fakeEngine(() => ({ exitCode: 0, skipPdf: true, log: 'no output here\n' })));

    const result = await executeLatex({ content: 'x' });

    expect(result).toContain('LaTeX compilation failed');
  });

  it('runs the engine once per requested pass', async () => {
    const outDir = makeTmp('latex-pass-');
    const outputPath = join(outDir, 'twice.pdf');
    let compileCalls = 0;

    setExeca(
      fakeEngine(() => {
        compileCalls++;
        return { exitCode: 0 };
      }),
    );

    const result = await executeLatex({ content: 'x', outputPath, passes: 2 });

    expect(result).toContain('Passes: 2');
    expect(compileCalls).toBe(2);
  });

  it('clamps passes into the 1..3 range', async () => {
    const outDir = makeTmp('latex-pass-clamp-');
    const outputPath = join(outDir, 'many.pdf');
    let compileCalls = 0;

    setExeca(
      fakeEngine(() => {
        compileCalls++;
        return { exitCode: 0 };
      }),
    );

    const result = await executeLatex({ content: 'x', outputPath, passes: 99 });

    expect(result).toContain('Passes: 3');
    expect(compileCalls).toBe(3);
  });
});
