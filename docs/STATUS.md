# CodeYang 工程现状

本文件是项目的**唯一**状态来源。所有数字均为可复现的实测值，不包含主观评分。

> 历史审计与改进报告已归档压缩（见 [`ARCHIVE_NOTICE.md`](./ARCHIVE_NOTICE.md)）。其中的分数声明已过时，不再维护，也不代表当前状态。

---

## 如何自行复现

```bash
npm ci
npx tsc --noEmit            # 类型检查
npx eslint src/ --ext .ts   # 静态检查
npm test                    # 测试
npx vitest run --coverage   # 覆盖率
```

---

## 实测指标

| 指标 | 值 | 采集方式 |
|---|---|---|
| 版本 | 2.1.0 | `package.json` |
| 源文件（非测试） | 248 个 `.ts` | `src/` 递归统计 |
| 源码行数（非测试） | 41,416 行 | `src/` 递归统计 |
| 测试文件 | 176 个 | vitest 汇总 |
| 测试用例 | 3,453 通过 / 7 跳过¹ / 0 失败 | `npm test` |
| 测试耗时 | ~81 秒（`maxWorkers: 4`） | `npm test` |
| 语句覆盖率 | 81.93% | `vitest --coverage` |
| 分支覆盖率 | 81.77% | `vitest --coverage` |
| 函数覆盖率 | 88.11% | `vitest --coverage` |
| `tsc --noEmit` | 0 错误（strict 全开） | CI `lint` job |
| `eslint src/` | 0 错误 / 0 警告 | CI `lint` job |
| 模块目录 | 28 个 | `src/` 一级目录 |
| 内置工具 | 82 个 | `tools` / `toolSchemas()` 运行时计数 |
| 库导出 | 34 个 | `Object.keys(await import('src/lib.ts'))` |

> **覆盖率说明：** 上表数字由 `npx vitest run --coverage`（约 1.6 分钟）实测得出。`sandbox/sandbox-runner.ts` 在 fork 子进程中执行，v8 覆盖率不采集这部分，因此真实覆盖略高于报告值。

> **数字采集口径：** 源文件/行数 = `src/` 下非 `*.test.ts` 的 `.ts` 文件，`Measure-Object -Line` 逐文件累计；内置工具数 = 运行时 `tools.length`。数据采集于 2026-12-28，HEAD `0dfa882` + 多模态改动。

> **¹ 测试跳过说明：** 7 个跳过均为平台条件性跳过（`describe.skipIf`）：macOS 和 Windows 特定的网络隔离测试只在对应平台运行。CI 在 3 OS × 3 Node 版本的矩阵上运行，每个平台都会执行其对应的测试。测试失败即阻断合并（无重试绕过）。

---

## 分发形态

**CLI 产品 + 库入口。**

### 库形式（编程使用）

```ts
import { Agent, tools, isPrivateIP, envNames } from 'codeyang';
```

`package.json` 的 `main`/`types` 指向 `dist/lib.js` / `dist/lib.d.ts`，共 34 个运行时导出，覆盖：

| 分类 | 导出 |
|---|---|
| Agent | `Agent`、`AgentCallbacks`、`createLLMClient`、`buildBaseSystemPrompt` |
| 工具 | `tools`、`getTool`、`toolSchemas`、`ToolContext` |
| 安全 | `isPrivateIP`、`validateUrl`、`findPathViolations` |
| 权限 | `checkPermission` |
| 配置 | `getConfig`、`ENV_SPECS`、`envString`/`envInt`/`envBool`、`renderEnvHelp` |
| 编排器 | `Runtime`、`AgentWorker`（`src/superagent/`，触发→评估→工单闭环） |
| 错误 | `CodeYangError`、`ErrorCode` |

导入 `src/lib.ts` **无副作用**：不读 stdin、不起服务、不 spawn 进程。CLI 入口 `src/index.ts` 仍然零导出。

多模态输入从库入口也可用：`Agent.run()` 接受 `string` 或内容块数组，图片以
`{ type: 'image', source: { type: 'base64', media_type, data } }` 传递。CLI 侧的
`@image:path` 语法由 `buildImageMessageContent()` 转成这个形状。

### 命令行形式

四个 bin 入口：

| 命令 | 入口 | 用途 |
|---|---|---|
| `codeyang` | `dist/index.js` | 交互式 / 一次性任务 |
| `codeyangx` | `dist/codeyangx.js` | 精简启动器 |
| `codeyang-web` | `dist/web-server.js` | Web 服务（前端为骨架） |
| `codeyang-setup` | `dist/setup-wizard.js` | 配置向导 |

**npm 发布状态：未发布。** `npm view codeyang` 返回 404。当前只能从源码构建使用。

---

## 已知短板（按影响排序）

| # | 问题 | 现状 |
|---|---|---|
| 1 | 未发布到 npm | 用户需自行 clone + build。`npm view codeyang` 返回 404 |
| 2 | 部分入口仍缺测试 | `bridge/server.ts` 约 4%；`sandbox/sandbox-runner.ts` 由 fork 子进程执行，v8 覆盖率不采集（已有 10 个真实 fork 测试） |
| 3 | 前端未完成 | `web/client` 仅 `App.tsx` 骨架；WPS 加载项与 VS Code 扩展为实验性 |

---

## 适用判断

**适合：**
- 命令行环境下需要 AI 编码助手的个人与小团队
- 需要严格权限控制、审计日志、沙箱隔离的场景
- 想参考 AI Agent 工程实现（权限层、工具调度、上下文管理）

**不适合：**
- 需要成熟 Web/IDE 图形界面的场景
- 需要长期 SLA 保证的生产关键系统

---

**最后更新**：与 `master` 分支 HEAD 同步。修改代码后请同步更新本文件的实测指标。
