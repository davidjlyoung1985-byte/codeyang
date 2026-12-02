# Internal Development Documents

**Purpose**: 开发过程记录——计划、进度跟踪、决策留痕。

**这里的东西不是质量证明。** 当前项目状态请看 [`../STATUS.md`](../STATUS.md)。

---

## 为什么这些文件被移到这里

这些文档原先散落在仓库根目录（19 份）。它们有两个共同问题：

1. **数字会漂移。** 每份都是某个时间点手抄的，彼此矛盾——同一项覆盖率在不同文件里出现过
   77.7%、78.66%、82%、83%。读者无法判断该信哪个。
2. **结论会自我强化。** 多份文档给出了主观评分（86/100、93.5/100、94/100），
   并互相引用，逐渐被当成事实。实际复核后：覆盖率 78.66%（不是 82-83%）、
   测试 3,153 个（不是 3,001）、`bridge/server.ts` 覆盖率 49%（不是自评暗示的"已解决"）。

**现在唯一的状态来源是 [`../STATUS.md`](../STATUS.md)，且它由 `npm run status` 自动生成。**
不要手抄指标。

---

## 文件索引

### 过程总结（时间序，越靠下越旧）

| 文件 | 内容 |
|---|---|
| [`FINAL_SUMMARY.md`](./FINAL_SUMMARY.md) | 三阶段改进的收尾总结 |
| [`PHASE3_SUMMARY.md`](./PHASE3_SUMMARY.md) | 第三阶段（Markdown 渲染等） |
| [`PHASE2_SUMMARY.md`](./PHASE2_SUMMARY.md) | 第二阶段（reflect 命令、UI 组件） |
| [`IMPROVEMENT_SUMMARY.md`](./IMPROVEMENT_SUMMARY.md) | 第一阶段快速概览 |
| [`IMPROVEMENT_REPORT.md`](./IMPROVEMENT_REPORT.md) | 第一阶段详细报告 |

> 以上五份的"下一步"和"待办"均已完成或作废，见 [`NEXT_STEPS.md`](./NEXT_STEPS.md)（同属历史）。

### 专题分析与提案

| 文件 | 内容 | 现状 |
|---|---|---|
| [`PROJECT_EVALUATION.md`](./PROJECT_EVALUATION.md) | 自评分 86/100 | **结论作废**：覆盖率虚高 4 个百分点，未评估仓库卫生 |
| [`GATEWAY_IMPROVEMENT_PROPOSAL.md`](./GATEWAY_IMPROVEMENT_PROPOSAL.md) | Gateway 重构提案 | 已实施 |
| [`CODE_QUALITY_IMPROVEMENTS.md`](./CODE_QUALITY_IMPROVEMENTS.md) | 代码质量改进清单 | 部分实施 |
| [`CONTINUOUS_IMPROVEMENTS_ROUND_2.md`](./CONTINUOUS_IMPROVEMENTS_ROUND_2.md) | 第二轮持续改进 | 已实施 |
| [`FEATURE_IMPROVEMENTS_PROGRESS.md`](./FEATURE_IMPROVEMENTS_PROGRESS.md) | 功能改进进度 | 历史快照 |
| [`IMPROVEMENT_SUMMARY_2024_11_30.md`](./IMPROVEMENT_SUMMARY_2024_11_30.md) | 11-30 改进快照 | 历史快照 |
| [`SUMMARY.md`](./SUMMARY.md) | 早期总览 | 历史快照 |

### 发布与协作记录

| 文件 | 内容 |
|---|---|
| [`PUSH_GUIDE.md`](./PUSH_GUIDE.md) | 首次推送到 GitHub 的操作指南（一次性，已完成） |
| [`PR_DESCRIPTION.md`](./PR_DESCRIPTION.md) | 历史 PR 描述草稿 |
| [`LOCAL_INSTALL_GUIDE.md`](./LOCAL_INSTALL_GUIDE.md) | 本地安装草稿 → 正式版见 [`../LOCAL_DEPLOYMENT_GUIDE.md`](../LOCAL_DEPLOYMENT_GUIDE.md) |
| [`NPM_PUBLISH_CHECKLIST.md`](./NPM_PUBLISH_CHECKLIST.md) | npm 发布检查清单（未执行，项目仍未发布） |
| [`CLOUDDRIVE_INTEGRATION_REPORT.md`](./CLOUDDRIVE_INTEGRATION_REPORT.md) | 云盘工具集成记录（对应代码尚未合入） |

版本发布说明在 [`../releases/`](../releases/)。

---

## 如何验证项目质量（不要读这些文件）

| 想知道的 | 去哪里看 |
|---|---|
| 当前实测指标 | `npm run status` → [`../STATUS.md`](../STATUS.md) |
| 测试是否通过 | CI Actions 页面；本地 `npm test` |
| 覆盖率真实值 | `npx vitest run --coverage` 生成的 `coverage/coverage-summary.json` |
| 类型与静态检查 | `npx tsc --noEmit`、`npx eslint src/ --ext .ts` |
| 安全状况 | GitHub Security 页；[`../SECURITY.md`](../SECURITY.md) |

---

**读者**：维护者与贡献者
**性质**：过程记录，非质量认证
**最后整理**：2026-12-02（从仓库根目录迁入，去重并修正索引）
