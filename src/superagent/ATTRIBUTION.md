# dsh-superagent 归属说明 / Attribution

`src/superagent/` 目录中的领域核心（`core/`）移植自 DeepSeek Harness 团队开源的
**dsh-superagent** 原型：

- 上游仓库：<https://github.com/deepseek-ai/dsh-superagent-prototype>
- 上游路径：`src/core/*.ts` 与 `tests/core-engine.spec.ts`、`tests/stage.spec.ts`
- 许可证：MIT，Copyright (c) 2026 DeepSeek Harness Team（全文见仓库根 `LICENSE` 与本目录的
  [`LICENSE.dsh-superagent`](./LICENSE.dsh-superagent)）
- 架构文档：<https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/007-architecture.md>

上游声明该代码是「研究原型，非官方 DeepSeek 产品」，因此本仓库按下列方式保持可核对性。

## 移植范围与差异

| 上游 | 本仓库 | 说明 |
| --- | --- | --- |
| `src/core/model.ts` | `src/superagent/core/model.ts` | 逐行一致，仅 import 说明符 `.ts` → `.js` |
| `src/core/ports.ts` | `src/superagent/core/ports.ts` | 同上 |
| `src/core/engine.ts` | `src/superagent/core/engine.ts` | 同上，去掉未使用的 `ChannelRef` 导入（codeyang 开启 `noUnusedLocals`） |
| `src/core/{part,intake,evals,tickets,assignments,replies}.ts` | 同名 | 同上，去掉未使用的 `latestReport` 导入 |
| `src/core/{errors,reasons,stage,ids,memory,index}.ts` | 同名 | 同上 |
| `tests/core-engine.spec.ts`、`tests/stage.spec.ts` | `core/engine.test.ts`、`core/stage.test.ts` | 断言未改，只调整 import 路径 |

两处**行为等价**的本地改写：

1. `model.ts` 的 `latestReport` / `readUntil` 使用 `Array#findLast`，codeyang 的 `tsconfig`
   target 为 ES2022（未含 `lib.es2023`）。改为本地 `lastMatching()` 辅助函数，语义相同。
2. 每个文件头部注明上游路径，便于与上游做 diff。

上游 `core/` 的设计约束在本仓库继续保持：**`core/` 不 import 任何 `core/` 之外的东西**
（除 `node:crypto` 的哈希），自身不做 I/O。codeyang 侧的一切外部能力都通过 `ports.ts`
中的 `Repositories`、`Policy`、`SourceScope`、`Assessor`、`Executor`、`Outbox` 六个端口注入。

## 未移植的上游部分

上游是一个 DeepSeek Harness（DSH）插件包，依赖 25 个 `@deepseek-ai/*` 运行时包
（`cordis` DI 容器、`dsh-agent`、`dsh-session`、`dsh-llm` 等，版本多为 0.2.x alpha/rc）。
codeyang 没有这套运行时，因此这些部分按需在 `src/superagent/` 下重写而不是移植：

| 上游 | codeyang 侧对应 |
| --- | --- |
| `src/app/store.ts`（SQLite） | `store/FileRepositories.ts`（JSON 文件 + 事务快照） |
| `src/policy.ts` | `policy/SettingsPolicy.ts` |
| `src/app/assessment.ts`（MasterAssessor） | `adapters/LlmAssessor.ts`（走 codeyang 的 `LLMClient`） |
| `src/executor/dsh.ts`（DshExecutor） | `adapters/CodeyangExecutor.ts`（走 codeyang 的 `Agent` 循环） |
| `src/app/outbox.ts` | `adapters/FileOutbox.ts` |
| `src/sources/github*.ts` | `sources/GitHubSource.ts` |
| `src/client/`（React 面板） | 未移植（codeyang 有自己的 `web/`） |
