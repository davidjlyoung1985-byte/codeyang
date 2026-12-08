/**
 * 死代码守卫。
 *
 * 背景：`src/performance/` 曾经存在 642 行、21 个测试的限流/并发/缓存实现，
 * 而 `src/gateway/` 里另有一套自己的 `TokenBucketRateLimiter`。两套限流器
 * 谁都不是"错"的，但只有一套在跑——于是 bug 修在了没人调用的那套上，
 * 而测试全绿。测试数量给了虚假的安全感。
 *
 * 这个测试把"某个模块目录没人 import"从代码评审时的偶然发现，
 * 变成每次 `npm test` 都会检查的机械约束。
 *
 * 怎么修：
 *   - 如果模块确实有用 → 接进调用链，然后从这里删掉 allowlist 条目；
 *   - 如果没用 → 删掉目录。
 * 不要为了让它变绿而往 allowlist 里塞东西。allowlist 上的每一条都是一笔债。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// 本文件位于 src/ 根下，所以 SRC 就是自身所在目录。
// 早期写成 path.resolve(__dirname, '..')，于是扫的是仓库根目录，
// 把 .git/ dist/ node_modules/ 当成了"模块"，报了 20 个假失败。
const SRC = __dirname;

/**
 * 允许"无人引用"的模块目录，每条都必须写明理由。
 * key = 目录名，value = 为什么它可以是孤岛。
 */
const ALLOWED_ORPHANS: Record<string, string> = {
  database:
    'SQLite 版会话存储，sessionStore.ts 用的是 JSON 文件，此路尚未接线。' + '已登记为技术债；接入或删除后请移除本条。',
  benchmark: '只含 *.bench.ts，由 `npm run bench` 直接跑，不参与运行时调用链。',
  e2e: '只含 e2e.test.ts，是纯测试目录，本就应当没有生产代码入边。',
};

function moduleDirs(): string[] {
  return fs
    .readdirSync(SRC, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name);
}

/** 递归收集 src/ 下的 .ts 文件（含测试，因为测试也算"有人用"）。 */
function tsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) tsFiles(full, out);
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

const allTsFiles = tsFiles(SRC);

/**
 * 预先把每个文件里的 import 说明符全部抽出来，只读一遍文件。
 *
 * 早期版本对每个模块目录都重读全部 233 个源文件，30 个目录 = 7000 次读取，
 * 慢到让这个测试看起来像挂了。守卫本身不该成为负担。
 */
const importsByFile: { file: string; specs: string[] }[] = allTsFiles.map((file) => {
  const text = fs.readFileSync(file, 'utf8');
  const specs: string[] = [];
  // 只认真正的 import/export-from 语句，不认注释和字符串里出现目录名——
  // 否则一段写着 "see performance/ for details" 的注释就能让守卫失效。
  const importRe = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
  for (const match of text.matchAll(importRe)) specs.push(match[1]);
  return { file, specs };
});

/** 判断模块 `mod` 是否被自身之外的代码 import。 */
function hasInboundImport(mod: string): boolean {
  const marker = `${path.sep}${mod}${path.sep}`;
  const specRe = new RegExp(`(^|/)${mod}/`);
  return importsByFile.some(({ file, specs }) => !file.includes(marker) && specs.some((s) => specRe.test(s)));
}

describe('死代码守卫：每个模块目录都应有入边', () => {
  const dirs = moduleDirs();

  it('src/ 下应当存在模块目录（守卫本身不能因为路径错了而空转）', () => {
    expect(dirs.length).toBeGreaterThan(20);
  });

  it.each(dirs)('%s 有入边，或在 allowlist 中并写明理由', (dir) => {
    const orphan = !hasInboundImport(dir);
    if (!orphan) return; // 有人 import，通过。

    const reason = ALLOWED_ORPHANS[dir];
    expect(
      reason,
      `模块 src/${dir}/ 没有被任何其他文件 import，但也不在 allowlist 里。\n` +
        `要么把它接进调用链，要么删掉它。\n` +
        `如果确实需要保留成孤岛，在 ALLOWED_ORPHANS 里写明理由。`,
    ).toBeTruthy();
    // 理由不能是敷衍的一句话占位。
    expect(reason!.length, `ALLOWED_ORPHANS['${dir}'] 的理由太短，说明不清`).toBeGreaterThan(15);
  });

  it('allowlist 里不应留下已经被接线的条目', () => {
    // allowlist 一旦过期，就会变成"永久豁免"，掩盖后来才断掉的边。
    const stale = Object.keys(ALLOWED_ORPHANS).filter(
      (dir) => fs.existsSync(path.join(SRC, dir)) && hasInboundImport(dir),
    );
    expect(stale, `这些目录已经有入边了，请从 ALLOWED_ORPHANS 里删掉：${stale.join(', ')}`).toEqual([]);
  });

  it('allowlist 里不应残留已删除的目录', () => {
    const missing = Object.keys(ALLOWED_ORPHANS).filter((dir) => !fs.existsSync(path.join(SRC, dir)));
    expect(missing, `这些目录已不存在，请从 ALLOWED_ORPHANS 里删掉：${missing.join(', ')}`).toEqual([]);
  });
});
