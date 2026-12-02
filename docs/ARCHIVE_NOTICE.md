# 历史文档归档说明

## 归档内容

原 `docs/archive/` 目录（206 个文件，2.0M）已压缩为 `archive.tar.gz`，包含项目开发过程中的审计报告、改进计划、阶段性总结等过程记录。

## ⚠️ 重要说明

**归档文件中的内容已过时，请勿作为项目当前状态的参考。**

- 包含过时的评分声明（如 80/100、85/100、93.5/100、94/100 等）
- 这些数字来自不同时间点、不同评估方法，彼此矛盾
- **不代表项目当前状态**

## 当前有效文档

项目当前的真实状态请见：

- **[STATUS.md](./STATUS.md)** - 可复现的实测指标（唯一状态来源）
- **[README.md](../README.md)** - 项目介绍与快速开始
- **[architecture.md](./architecture.md)** - 架构设计
- **[SECURITY.md](./SECURITY.md)** - 安全指南

## 未压缩的过程记录

另有一些较新的过程记录没有进入 `archive.tar.gz`，而是留在 [`internal/`](./internal/)：

- **[internal/](./internal/)** - 阶段总结、改进提案、自评报告。索引见 [`internal/README.md`](./internal/README.md)
- **[releases/](./releases/)** - 各版本发布说明

**同样不要引用其中的数字与评分。** 尤其是 `internal/PROJECT_EVALUATION.md` 的 86/100 自评分，
经复核覆盖率虚高约 4 个百分点，且未评估仓库卫生状况，结论已作废。

## 如何查看归档

```bash
# 解压查看历史文档
cd docs
tar -xzf archive.tar.gz

# 查看特定文件
tar -xzf archive.tar.gz archive/README.md --strip-components=1
```

## 为什么保留

保留是为了记录决策过程与技术演进，便于回溯"当时为什么这么做"。其中的技术分析（如 SSRF 防护设计、沙箱隔离方案）仍有参考价值，但**其中的结论和评分请勿引用**。

## 归档日期

2024-11-30
