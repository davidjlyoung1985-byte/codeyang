# CodeYang 改善计划

> 建立日期：2026-12-09
> 基线提交：`39a02a2` (master)
> 本计划所有条目均由**实测**得出，附复现命令。完成一项请在「状态」列打勾。

---

## 基线现状（实测）

| 项目 | 实测值 | 命令 |
|---|---|---|
| `tsc --noEmit` | 0 错误 | `npx tsc --noEmit` |
| `eslint src/` | 0 错误 / 18 警告 | `npx eslint src/ --ext .ts` |
| 测试 | 3198 通过 / **2 失败** / 7 跳过 / 102s | `npm test` |
| 行覆盖率 | 78.66% | `npx vitest run --coverage` |
| 分支覆盖率 | 79.30% | 同上 |
| 函数覆盖率 | 87.01% | 同上 |
| CI (master) | **红** — CI / Security / Benchmark 全失败 | `gh run list` |
| npm 发布 | 未发布（404） | `npm view codeyang` |

**核心结论：代码本身健康，卡住的是 CI 配置和几个收尾问题。**

---

## P0 — 让 CI 变绿（预估 2 小时）

CI 全红是当前最公开、也最容易修复的问题。四个独立根因，互不相关。

### P0-1 vitest `--bail` 参数缺值

**证据**（ubuntu / macos 全部 job 一致报错）：
```
CACError: option `--bail <number>` value is missing
```

**位置**：`.github/workflows/ci.yml` L56、L61
```yaml
run: npm test -- --bail --pool=threads --maxWorkers=2   # L56
run: npm test -- --bail                                  # L61
```

**修复**：`--bail` 在 vitest 中需要一个数字参数。

```yaml
run: npm test -- --bail=1 --pool=threads --maxWorkers=2
```

**验收**：ubuntu / macos 的 Test job 不再是 `CACError`。

---

### P0-2 Windows 上 better-sqlite3 编译失败

**证据**：
```
gyp ERR! find VS could not find a version of Visual Studio 2017 or newer to use
gyp ERR! cwd D:\a\codeyang\codeyang\node_modules\better-sqlite3
```

**根因**：`better-sqlite3` 是原生模块，GitHub Actions 的 `windows-latest` 镜像没有 VS C++ 工具链。

**注意**：`src/database/` 是孤儿模块（0 入边，见 P1-1），但 `DatabaseManager.ts` 确实 `import Database from 'better-sqlite3'`，所以不能简单从 dependencies 删掉。

**三个可选方案**（按推荐度排序）：

**方案 A（推荐）：CI 里改为预编译二进制**
```yaml
- name: Install dependencies
  run: npm ci --ignore-scripts
- name: Rebuild native modules (Windows only)
  if: runner.os == 'Windows'
  run: npm rebuild better-sqlite3 --build-from-source=false
```
`better-sqlite3` 官方为 Node 18/20/22 × win32-x64 提供 prebuilt。

**方案 B：Windows job 跳过原生模块相关测试**
把 `src/database/*.test.ts` 加入 Windows 的条件性跳过（`describe.skipIf(process.platform === 'win32')`），沿用现有 7 个平台条件跳过测试的惯例。

**方案 C：把 better-sqlite3 移到 `optionalDependencies`**
代码侧用动态 `import()` + try/catch，缺失时降级为 JSON 存储。改动最大，但最健壮 —— 因为 `sessionStore.ts` 本来就是用 JSON 文件的，SQLite 只是可选路径。

**验收**：`windows-latest` 的 Test job 通过。

---

### P0-3 qs 传递依赖 DoS 漏洞

**证据**：
```
qs : qs.stringify with arrayFormat 'comma' throws an uncaught TypeError
     on array elements carrying a non-callable own toString (DoS)
     GHSA-6pq8-jhm2-2vcw
```

**依赖链**：
```
codeyang → @modelcontextprotocol/sdk@1.32.2 → express@5.3.0 → qs@6.16.0
```

**修复**：`qs@6.17.1` 已修复。在 `package.json` 的 `overrides` 中加一条（项目已有 `esbuild` override 先例）：
```json
"overrides": {
  "esbuild": "^0.28.1",
  "qs": "^6.17.1"
}
```

**验收**：`npm audit --audit-level=high` 退出码 0；Security workflow 的 NPM Audit job 通过。

---

### P0-4 TruffleHog 在 schedule 触发时无法扫描

**证据**：
```
BASE and HEAD commits are the same. TruffleHog won't scan anything.
```

**根因**：`security.yml` 用 `base: ${{ github.event.repository.default_branch }}`，在 `schedule` 触发时 base 与 head 指向同一 commit。

**修复**：schedule 场景改为全历史扫描。
```yaml
- name: TruffleHog
  uses: trufflesecurity/trufflehog@main
  with:
    base: ${{ github.event_name == 'schedule' && '' || github.event.repository.default_branch }}
    head: HEAD
    extra_args: --only-verified
```
（`base` 为空字符串时 TruffleHog 会扫描整个分支历史。）

**验收**：Security workflow 手动 `workflow_dispatch` 和 schedule 均通过。

---

## P1 — 代码健康（预估 3 小时）

### P1-1 处理 `observability` 孤儿模块

**证据**：`module-reachability.test.ts` 失败
```
模块 src/observability/ 没有被任何其他文件 import，但也不在 allowlist 里
```

**现状**：`observability` 含 `Alerting.ts`(10.7K) / `MetricsCollector.ts`(10.8K) / `StructuredLogger.ts`(8.7K)，与已经在用的 `src/metrics/`(5 入边) 和 `src/tracing/`(4 入边) 功能重叠。

**决策点**（需人工判断，不要盲目加 allowlist）：

- **若 observability 是新一代实现** → 把 `metrics` + `tracing` 的调用方迁移过来，删除旧模块
- **若 observability 是废弃实验** → 删除整个目录（含 `observability.test.ts`），减少 30K 死代码
- **若暂时保留** → 在 `ALLOWED_ORPHANS` 写清理由（参照现有 `database` 条目的写法）

**不建议**：只为让测试变绿而加一行 allowlist 却不说明理由 —— 这个测试存在的意义就是防这个。

**验收**：`npx vitest run src/module-reachability.test.ts` 通过。

---

### P1-2 登记 `CODEYANG_MAX_CONCURRENT_TOOLS`

**证据**：`env-drift.test.ts` 失败
```
CODEYANG_MAX_CONCURRENT_TOOLS  <- agent/AgentToolExecutor.ts
```

**现状**：`src/agent/AgentToolExecutor.ts:98`
```ts
const MAX_CONCURRENT_TOOLS = Number(process.env['CODEYANG_MAX_CONCURRENT_TOOLS'] || '8');
```
该变量被真实读取，但没在 `src/config/env.ts` 的环境变量注册表里声明。

**修复**：在 `src/config/env.ts` 的 `ENV_SPECS` 中补一条（含类型、默认值 `8`、说明）。顺带让 `codeyang-setup` 的 `renderEnvHelp()` 能展示它。

**验收**：`npx vitest run src/config/env-drift.test.ts` 通过。

---

### P1-3 收敛 `CodeAnalysisTool.ts` 的类型逃逸

**证据**：全项目 `: any` 共 13 处，其中 8 处在 `CodeAnalysisTool.ts`；`eslint-disable` 共 20 处，其中 9 处也在同一文件。该文件 537 行，是全项目最大源文件的第 4 名。

**修复方向**：
- `@babel/traverse` 和 `acorn-walk` 的 AST 节点类型改用 `@types/babel__traverse` 提供的 `Node` / `NodePath`，配合类型守卫替代 `any`
- 把 Visitor 逻辑拆到 `src/tools/analysis/visitors/` 子目录，单文件控制在 200 行内
- 每删一处 `: any` 或 `eslint-disable` 就补一个边界测试

**验收**：该文件 `: any` = 0、`eslint-disable` = 0，测试数不减少。

---

## P2 — 仓库卫生（预估 1.5 小时）

### P2-1 根目录报告归档

**现状**：根目录 10 个 `.md`，其中 8 个是过程性报告：

```
API_DOCS_COMPLETION.md          ← 归档
FINAL_EVALUATION.md             ← 删除（已被 docs/STATUS.md 取代）
FINAL_PROJECT_SCORE.md          ← 删除（见 P2-2）
GITHUB_PUSH_GUIDE.md            ← 移到 docs/
NEXT_OPTIMIZATION_PLAN.md       ← 归档
PERFORMANCE_OPTIMIZATION_PLAN.md    ← 归档
PERFORMANCE_OPTIMIZATION_REPORT.md  ← 归档
SUCCESS_REPORT.md               ← 归档
README.md                       ← 保留
SECURITY.md                     ← 保留
```

`docs/STATUS.md` 已声明自己是「唯一状态来源」，根目录不应再并列多个状态文档。

**操作**：新建 `docs/archive/` 目录，过程报告移入，README 顶部保留一行指向归档的链接。

---

### P2-2 删除 `FINAL_PROJECT_SCORE.md`

**理由**（这份文件会在 GitHub 首页被任何人打开）：

1. 评分表算术错误：`25+22+23+21+21 = 112`，文件写 `92`；满分列 `25×5 = 125`，分母标 `/100`
2. 覆盖率声称 82-83%，实测 78.66%
3. 测试声称「0 跳过 0 失败」，实测 7 跳过 2 失败
4. 对标「与 Cursor、Devin 持平」——对方是已商用产品，本项目 npm 未发布、0 star、web 前端是骨架
5. 签名「评估者：Claude Opus 5.5」——不存在该型号

**替代**：`docs/STATUS.md` 已经在做正确的事（可复现命令 + 实测数字 + 主动列出已知短板），让它成为唯一事实来源。

---

### P2-3 同步 STATUS.md 数字

| 位置 | 现值 | 应改为 |
|---|---|---|
| STATUS.md 语句覆盖率 | 77.8% | 78.66% |
| STATUS.md 分支覆盖率 | 79.5% | 79.30% |
| STATUS.md 函数覆盖率 | 85.6% | 87.01% |
| STATUS.md 测试 | 3001 通过 / 7 跳过 / 0 失败 | 3,198 / 7 / **2**（P1 完成后回到 0） |
| STATUS.md eslint | 0 错误 0 警告 | 0 错误 **18 警告** |
| README 徽章 | "3001 tests passing / 0 skipped / 0 failed" | 同步实测值 |

**建议**：给 STATUS.md 加一个 `npm run status` 脚本自动采集这些数字，避免手工同步再次漂移。

---

### P2-4 GODEBUG / TODO 清理

**现状**：非测试源码中 `TODO`/`FIXME`/`XXX` 共 70 处，分布：

```
tools/              28
tools/definitions/  11
errors/             10
utils/               7
qt/tools/            4
```

**操作**：
- 每条 TODO 转为 GitHub Issue 并打 `tech-debt` 标签，代码里改成 `// TODO(#123): ...`
- 无法转 Issue 的直接删除注释
- 目标：源码中无裸 TODO

---

## P3 — 功能补全（预估 1-2 周，需排期）

### P3-1 npm 发布

**现状**：`npm view codeyang` → 404。这是 `docs/STATUS.md` 自列的第 1 号短板。

**前置条件**：
- [ ] P0 全部完成，CI 绿
- [ ] `npm pack --dry-run` 确认 `files` 白名单只含 `dist` + 必要文档
- [ ] 确认 `bin` 四个入口在干净环境下都能启动
- [ ] LICENSE / README / repository 字段完整（已满足）

**发布**：先 `npm publish --dry-run`，再 `npm publish --tag next`，观察一周后转 `latest`。

---

### P3-2 web 前端

**现状**：`web/client` 只有 `App.tsx`(5.8K) + `main.tsx`(218B)，`STATUS.md` 自认「仅骨架」。而 `web/server/index.ts`(10.2K) 是完整的。

**决策**：要么排期做完（Chat 界面 + 会话列表 + 工具调用可视化），要么从 README 里移除 Web 相关宣传，不要在功能列表里占位。

---

### P3-3 实验性模块定性

以下模块标记为实验性但占着 `src/` 一级目录，需明确留或删：

```
src/qt/           Qt 迁移工具（7 入边，有真实使用）
src/tot/          Tree-of-Thought（2 入边）
src/closed-loop/  闭环（9 入边）
src/a2a/          Agent-to-Agent 协议（2 入边）
src/experimental/ 反射式改进（6 入边）
```

建议：能给出使用场景的保留并补文档，给不出的移到 `experimental/` 统一管理，保持 `src/` 一级目录语义清晰。

---

## 执行顺序与里程碑

```
第 1 天   P0-1 P0-3 P0-4        CI 三个 job 转绿（配置类，风险低）
第 2 天   P0-2                  Windows 矩阵转绿
第 3 天   P1-1 P1-2             本地 2 个失败测试转绿 → 全绿
第 4 天   P2-1 P2-2 P2-3        仓库卫生 + 数字一致性
第 5 天   P1-3 P2-4             类型逃逸收敛 + TODO 清理
第 2 周   P3-1                  npm 首发
第 3-4 周 P3-2 P3-3             前端与模块定性
```

**里程碑判定**：

| 节点 | 标准 |
|---|---|
| M1（第 2 天） | `gh run list` 显示 CI / Security 均为 success |
| M2（第 3 天） | 本地 `npm test` → 3,200+ 通过 / **0 失败** |
| M3（第 5 天） | 根目录只剩 README.md + SECURITY.md；STATUS.md 数字与实测一致 |
| M4（第 2 周） | `npm view codeyang` 返回 2.0.2 |

---

## 不建议做的事

| 项目 | 原因 |
|---|---|
| 继续撰写新的评分报告 | 已有 8 份，边际价值为负；`docs/STATUS.md` 的实测表格已经够用 |
| 为通过测试而放宽断言 | 当前 2 个失败测试（orphan 守卫、env 漂移守卫）都是高质量守卫，放宽等于自毁防线 |
| 在 CI 上加 `continue-on-error` | 把红灯变灰灯，问题仍在，且会失去回归保护 |
| 追求覆盖率数字 | 78.66% 对 CLI Agent 已足够；应优先保证关键路径（security / permission / sandbox）的覆盖质量而非总量 |

---

## 附：快速验证脚本

```bash
# 全量健康检查（P0/P1 完成后应全绿）
npx tsc --noEmit && \
npx eslint src/ --ext .ts && \
npm test && \
npm audit --audit-level=high && \
gh run list --limit 3
```
