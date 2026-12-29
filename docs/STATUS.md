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
npm run status              # 实测指标表（依赖已构建的 dist/ 与 coverage/ 摘要）
npx vitest run --coverage   # 覆盖率（同时生成 coverage/coverage-summary.json）
```

---

## 实测指标

| 指标 | 值 | 采集方式 |
|---|---|---|
| 版本 | 2.1.0 | `package.json` |
| 源文件（非测试） | 248 个 `.ts` | `src/` 递归统计 |
| 源码行数（非测试） | 46,884 行（含空行）/ 41,782 行（非空） | `npm run status` |
| 测试文件 | 177 个 | `npm run status` |
| 测试用例 | 3,486 通过 / 7 跳过¹ / 0 失败 | `npm test` |
| 测试耗时 | ~106 秒（`maxWorkers: 4`） | `npm test` |
| 语句覆盖率 | 82.72% | `vitest --coverage` |
| 分支覆盖率 | 82.17% | `vitest --coverage` |
| 函数覆盖率 | 88.48% | `vitest --coverage` |
| `tsc --noEmit` | 0 错误（strict 全开） | CI `lint` job |
| `eslint src/` | 0 错误 / 0 警告 | CI `lint` job |
| 模块目录 | 28 个 | `npm run status` |
| 内置工具 | 85 个 definition | `npm run status` |
| 库导出 | 34 个 | `npm run status`（`dist/lib.js` 静态解析） |

> **覆盖率说明：** 上表数字由 `npx vitest run --coverage`（约 80 秒）实测得出。`sandbox/sandbox-runner.ts` 在 fork 子进程中执行，v8 覆盖率不采集这部分，因此真实覆盖略高于报告值。

> **数字采集口径：** 源文件/行数/测试文件/工具数/导出数由 `npm run status`（`scripts/status-report.mjs`）自动采集；测试用例与覆盖率来自 `npm test` 和 `npx vitest run --coverage` 的实际输出。数据采集于 2026-12-29，HEAD `b77b2b5`（web 控制台改动已合入）。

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
| `codeyang-web` | `dist/web-server.js` | REST/SSE Web 服务（`/api/chat`、`/wps` 页面） |
| `codeyang-setup` | `dist/setup-wizard.js` | 配置向导 |

**npm 发布状态：未发布。** `npm view codeyang` 返回 404。当前只能从源码构建使用。

### Web 控制台（源码运行）

```bash
npm run web:build   # 构建前端到 dist-web/client
npm run web:server  # 启动 http://127.0.0.1:3001（登录令牌默认为 DeepSeek API Key）
npm run web:dev     # 开发模式（Vite + 服务端）
```

支持流式输出、工具调用/结果展示、权限确认（允许一次 / 本会话始终允许 / 拒绝）、
Agent 提问（选项或文本回答）、会话列表与历史加载、取消运行。静态资源公开、
WebSocket 握手与 `/api/*` 需要令牌（`?token=` 或 `Authorization: Bearer`）：默认为
`~/.codeyang/config.json` 中的 DeepSeek API Key；设置 `CODEYANG_WEB_TOKEN` 时以该值为准；
两者都没有时启动会生成临时令牌并打印到终端。

---

## 已知短板（按影响排序）

| # | 问题 | 现状 |
|---|---|---|
| 1 | 未发布到 npm | 用户需自行 clone + build。`npm view codeyang` 返回 404 |
| 2 | 部分入口仍缺测试 | `sandbox/sandbox-runner.ts` 由 fork 子进程执行，v8 覆盖率不采集（已有 10 个真实 fork 测试） |
| 3 | 前端/扩展成熟度 | Web 控制台（`web/client` + `web/server`）为最小可用版本，无 UI 自动化测试（服务端协议有测试）；WPS 加载项与 VS Code 扩展为实验性 |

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

**最后更新**：2026-12-29，与 `master` 分支 HEAD `b77b2b5` 同步。修改代码后请同步更新本文件的实测指标。
