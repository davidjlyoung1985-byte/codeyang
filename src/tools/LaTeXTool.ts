/**
 * LaTeXTool — compile LaTeX sources into PDF using a local TeX engine.
 *
 * Supports xelatex / lualatex / pdflatex (MiKTeX or TeX Live). When no engine
 * is available on PATH the tool returns a clear installation hint instead of a
 * raw spawn error.
 */
import { execa } from 'execa';
import { mkdtemp, readFile, writeFile, copyFile, rm, mkdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, basename } from 'node:path';
import { resolveSafePath } from './shared.js';

export type LatexEngine = 'xelatex' | 'lualatex' | 'pdflatex';
export type LatexEngineChoice = 'auto' | LatexEngine;

export interface LatexCompileArgs {
  /** LaTeX source. If it has no `\documentclass`, it is wrapped in a minimal article document. */
  content?: string;
  /** Path to an existing `.tex` file to compile. */
  filePath?: string;
  /** Output PDF path (default: next to the input `.tex`, or `./latex-output.pdf` for content). */
  outputPath?: string;
  /** `auto` (default) prefers xelatex, then lualatex, then pdflatex. */
  engine?: string;
  /** Number of compilation passes (1-3, default 1). Use 2+ for cross-references/TOC. */
  passes?: number;
}

const ENGINE_CANDIDATES: readonly LatexEngine[] = ['xelatex', 'lualatex', 'pdflatex'];
const VALID_ENGINES = new Set<string>(['auto', ...ENGINE_CANDIDATES]);
const COMPILE_TIMEOUT_MS = 120_000;
const MAX_PASSES = 3;
const MAX_ERROR_CHARS = 2500;

interface RunResult {
  ok: boolean;
  exitCode: number | undefined;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  message?: string;
}

async function runEngine(engine: string, args: string[], cwd: string): Promise<RunResult> {
  try {
    const r = await execa(engine, args, {
      cwd,
      timeout: COMPILE_TIMEOUT_MS,
      reject: false,
      maxBuffer: 10 * 1024 * 1024,
    });
    const exitCode = typeof r.exitCode === 'number' ? r.exitCode : undefined;
    return {
      ok: exitCode === 0,
      exitCode,
      timedOut: Boolean(r.timedOut),
      stdout: r.stdout ?? '',
      stderr: r.stderr ?? '',
    };
  } catch (err) {
    const e = err as {
      exitCode?: number;
      timedOut?: boolean;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    return {
      ok: false,
      exitCode: e.exitCode,
      timedOut: Boolean(e.timedOut),
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? '',
      message: e.message,
    };
  }
}

async function engineAvailable(engine: string): Promise<boolean> {
  const r = await runEngine(engine, ['--version'], process.cwd());
  return r.ok;
}

function excerpt(text: string, max = MAX_ERROR_CHARS): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}\n... (truncated)`;
}

/** Pull the interesting lines (errors / file:line messages) out of a TeX log. */
function extractLogErrors(log: string): string[] {
  const lines = log.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length && out.length < 30; i++) {
    const line = lines[i] ?? '';
    if (/^!|:\d+:|^l\.\d+/.test(line)) {
      out.push(line);
      const next = lines[i + 1];
      if (line.startsWith('!') && next && next.trim()) {
        out.push(next);
        i++;
      }
    }
  }
  return out;
}

export async function executeLatex(args: LatexCompileArgs): Promise<string> {
  const content = typeof args.content === 'string' ? args.content : '';
  const filePath = typeof args.filePath === 'string' ? args.filePath.trim() : '';
  const outputPath = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
  const requestedEngine = (args.engine || 'auto').trim().toLowerCase();

  if (!content.trim() && !filePath) {
    return 'Error: provide LaTeX source via `content` or an existing `.tex` file via `filePath`.';
  }
  if (!VALID_ENGINES.has(requestedEngine)) {
    return `Error: unsupported engine "${args.engine}". Use one of: auto, xelatex, lualatex, pdflatex.`;
  }

  const passesRaw = typeof args.passes === 'number' && Number.isFinite(args.passes) ? Math.floor(args.passes) : 1;
  const passes = Math.min(MAX_PASSES, Math.max(1, passesRaw));

  // Resolve the engine: explicit choice, or first available on PATH.
  let engine: LatexEngine | null = null;
  if (requestedEngine === 'auto') {
    for (const candidate of ENGINE_CANDIDATES) {
      if (await engineAvailable(candidate)) {
        engine = candidate;
        break;
      }
    }
  } else if (await engineAvailable(requestedEngine)) {
    engine = requestedEngine as LatexEngine;
  }

  if (!engine) {
    return [
      `Error: no usable LaTeX engine found${
        requestedEngine === 'auto' ? ' (tried xelatex, lualatex, pdflatex)' : ` (${requestedEngine})`
      }.`,
      'Install a TeX distribution and make sure its bin directory is on PATH:',
      '  - MiKTeX (recommended on Windows): https://miktex.org/download',
      '  - TeX Live (all platforms): https://tug.org/texlive/',
      'Then re-run this tool; use engine="xelatex" for Chinese/Unicode documents.',
    ].join('\n');
  }

  let tempDir: string | null = null;
  try {
    let absInput = '';
    let compileCwd: string;
    let texName: string;
    let jobName: string;
    let outDir: string;

    if (filePath) {
      absInput = resolveSafePath(filePath);
      try {
        const st = await stat(absInput);
        if (!st.isFile()) return `Error: "${filePath}" is not a file.`;
      } catch {
        return `Error: input file not found: ${absInput}`;
      }
      compileCwd = dirname(absInput);
      texName = basename(absInput);
      jobName = basename(absInput, extname(absInput));
      tempDir = await mkdtemp(join(tmpdir(), 'codeyang-latex-'));
      outDir = tempDir;
    } else {
      const hasDocumentClass = /\\documentclass\b/.test(content);
      const source = hasDocumentClass
        ? content
        : [
            '\\documentclass{article}',
            '\\usepackage{amsmath,amssymb}',
            '\\begin{document}',
            content,
            '\\end{document}',
            '',
          ].join('\n');
      tempDir = await mkdtemp(join(tmpdir(), 'codeyang-latex-'));
      compileCwd = tempDir;
      texName = 'main.tex';
      jobName = 'main';
      await writeFile(join(tempDir, texName), source, 'utf-8');
      outDir = join(tempDir, 'out');
      await mkdir(outDir, { recursive: true });
    }

    // A filename starting with "-" would be parsed as an engine option.
    const texArg = texName.startsWith('-') ? `./${texName}` : texName;
    const compileArgs = [
      '-interaction=nonstopmode',
      '-halt-on-error',
      '-file-line-error',
      '-output-directory',
      outDir,
      texArg,
    ];

    const pdfPath = join(outDir, `${jobName}.pdf`);
    let last: RunResult | null = null;
    for (let i = 0; i < passes; i++) {
      last = await runEngine(engine, compileArgs, compileCwd);
      if (!last.ok) break;
      try {
        const st = await stat(pdfPath);
        if (!st.isFile() || st.size === 0) break;
      } catch {
        break;
      }
    }

    let pdfStat: Awaited<ReturnType<typeof stat>> | null = null;
    try {
      pdfStat = await stat(pdfPath);
      if (!pdfStat.isFile() || pdfStat.size === 0) pdfStat = null;
    } catch {
      pdfStat = null;
    }

    if (!last || !last.ok || !pdfStat) {
      const logPath = join(outDir, `${jobName}.log`);
      let logText = '';
      try {
        logText = await readFile(logPath, 'utf-8');
      } catch {
        // no log written
      }
      const errors = logText ? extractLogErrors(logText) : [];
      const rawDetail = last?.timedOut
        ? `timed out after ${COMPILE_TIMEOUT_MS / 1000}s`
        : (errors.length > 0
            ? errors.join('\n')
            : last?.stderr || last?.stdout || last?.message || 'engine produced no PDF'
          ).trim();
      const reason = last?.timedOut
        ? `timed out after ${COMPILE_TIMEOUT_MS / 1000}s`
        : `exit code ${last?.exitCode ?? 'unknown'}`;
      return `Error: LaTeX compilation failed (engine: ${engine}, ${reason}).\n${excerpt(rawDetail)}`;
    }

    // Decide the final PDF location.
    let absOutput: string;
    if (outputPath) {
      absOutput = resolveSafePath(outputPath);
      if (extname(absOutput).toLowerCase() !== '.pdf') absOutput += '.pdf';
    } else if (filePath) {
      absOutput = join(dirname(absInput), `${jobName}.pdf`);
    } else {
      absOutput = resolveSafePath('latex-output.pdf');
    }
    await mkdir(dirname(absOutput), { recursive: true });
    await copyFile(pdfPath, absOutput);

    return [
      'LaTeX compilation succeeded.',
      `Engine: ${engine}`,
      `Passes: ${passes}`,
      `Output: ${absOutput}`,
      `Size: ${(pdfStat.size / 1024).toFixed(1)} KB`,
    ].join('\n');
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
