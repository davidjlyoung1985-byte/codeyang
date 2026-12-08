#!/usr/bin/env node
/**
 * 生成 docs/STATUS.md 里那张实测指标表。
 *
 * 存在的理由：这些数字以前是手写维护的，于是不可避免地漂移了——
 * STATUS.md 曾宣称 eslint「0 错误 0 警告」（实际 16 个警告）、
 * 导出 28 个（实际 32 个）、测试 3,001 个（实际 3,018 个）。
 * 手抄的数字不是指标，是传言。让机器算。
 *
 * 用法：
 *   npm run status              # 打印 markdown 表格
 *   node scripts/status-report.mjs --json
 *
 * 覆盖率不在本脚本内计算：它需要跑完整测试套件（约 2 分钟），
 * 由 `npm run test:coverage` 单独产出，本脚本只读取已有的覆盖率摘要
 * 文件（coverage/coverage-summary.json）并原样引用其时间戳。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

/** 递归收集文件；跳过 node_modules / dist / 隐藏目录。 */
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/** 统计行数：'\n' 计数 + 末尾无换行的残余行，等价于 `wc -l`。 */
function countLines(file) {
  const text = fs.readFileSync(file, 'utf8');
  let newlines = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) newlines++;
  const hasTrailingPartial = text.length > 0 && text.charCodeAt(text.length - 1) !== 10;
  return newlines + (hasTrailingPartial ? 1 : 0);
}

function countNonBlankLines(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '').length;
}

const allFiles = walk(SRC);
const isTest = (f) => /\.(test|spec)\.ts$/.test(f);
const sourceFiles = allFiles.filter((f) => f.endsWith('.ts') && !isTest(f));
const testFiles = allFiles.filter((f) => isTest(f));

const sourceLines = sourceFiles.reduce((n, f) => n + countLines(f), 0);
const sourceLinesNonBlank = sourceFiles.reduce((n, f) => n + countNonBlankLines(f), 0);

const moduleDirs = fs
  .readdirSync(SRC, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

// 工具数与导出的真实值来自构建产物；未构建时退回静态正则，并标注来源。
function fromBuildOutput() {
  const lib = path.join(ROOT, 'dist', 'lib.js');
  if (!fs.existsSync(lib)) return null;
  // 动态 import 会真的执行 lib.js；这里只做静态解析，避免副作用。
  const text = fs.readFileSync(lib, 'utf8');
  const exportNames = new Set();
  for (const m of text.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) exportNames.add(name);
    }
  }
  return { exports: exportNames.size };
}

function countToolDefinitions() {
  const dir = path.join(SRC, 'tools', 'definitions');
  let count = 0;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.def.ts')) continue;
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    // 必须用 [ \t] 而不是 \s：\s 会匹配换行，`^\s*name:\s*'` 于是能跨行匹配，
    // 把一个 name 字段重复计入，工具数会凭空多出几个。计数必须精确。
    count += (text.match(/^[ \t]*name:[ \t]*'/gm) || []).length;
  }
  return count;
}

function readCoverage() {
  for (const rel of [
    'coverage/coverage-summary.json',
    'cov-summary/coverage-summary.json',
  ]) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) continue;
    const json = JSON.parse(fs.readFileSync(p, 'utf8'));
    const t = json.total;
    return {
      statements: t.statements.pct,
      branches: t.branches.pct,
      functions: t.functions.pct,
      lines: t.lines.pct,
      measuredAt: fs.statSync(p).mtime.toISOString(),
    };
  }
  return null;
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const build = fromBuildOutput();
const tools = countToolDefinitions();
const coverage = readCoverage();

const report = {
  version: pkg.version,
  sourceFiles: sourceFiles.length,
  sourceLines,
  sourceLinesNonBlank,
  testFiles: testFiles.length,
  moduleDirs: moduleDirs.length,
  tools,
  exports: build?.exports ?? null,
  binEntries: Object.keys(pkg.bin || {}).length,
  coverage,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const cov = (v) => (coverage ? `${v}%` : '_运行 `npm run test:coverage` 后填入_');
  console.log('| 指标 | 值 | 采集方式 |');
  console.log('|---|---|---|');
  console.log(`| 版本 | ${report.version} | \`package.json\` |`);
  console.log(`| 源文件（非测试） | ${report.sourceFiles} 个 \`.ts\` | \`src/\` 递归统计 |`);
  console.log(
    `| 源码行数 | ${report.sourceLines.toLocaleString('en-US')}（含空行）/ ${report.sourceLinesNonBlank.toLocaleString('en-US')}（非空） | \`scripts/status-report.mjs\` |`,
  );
  console.log(`| 测试文件 | ${report.testFiles} 个 | \`src/\` 递归统计 |`);
  console.log(`| 模块目录 | ${report.moduleDirs} 个 | \`src/\` 一级目录 |`);
  console.log(`| 内置工具 | ${report.tools} 个 definition | \`src/tools/definitions/*.def.ts\` |`);
  console.log(
    `| 库导出 | ${report.exports ?? '构建后才有值'} | \`dist/lib.js\` 静态解析 |`,
  );
  console.log(`| 语句覆盖率 | ${cov(coverage?.statements)} | \`vitest --coverage\` |`);
  console.log(`| 分支覆盖率 | ${cov(coverage?.branches)} | \`vitest --coverage\` |`);
  console.log(`| 函数覆盖率 | ${cov(coverage?.functions)} | \`vitest --coverage\` |`);
  if (coverage) {
    console.log(`\n覆盖率采集时间：${coverage.measuredAt}`);
  } else {
    console.log('\n未找到 coverage/coverage-summary.json——覆盖率一栏保持空值，不要手填。');
  }
}
