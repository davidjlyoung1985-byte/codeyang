# 归档说明

本目录存放**已冻结的过程性报告**。它们记录了某个时间点的状态，数字和结论均已过时，不再维护。

**当前项目状态请只看 [`../STATUS.md`](../STATUS.md)。**

---

## 为什么归档

这些报告的共同问题是：每完成一件事就新写一份"完成报告"/"优化报告"，导致根目录堆积了 8 份彼此矛盾的状态文档。例如测试数量在不同文件里分别写作 3001、3168、3207，覆盖率写作 77.71%、82-83%、78.66%。

`docs/STATUS.md` 采用另一种做法：只列实测数字 + 提供复现命令，并主动写明已知短板。它现在是唯一状态来源。

---

## 归档内容

| 文件 | 内容 | 归档原因 |
|---|---|---|
| `API_DOCS_COMPLETION.md` | API 文档补全记录 | 属于提交日志性质，无长期参考价值 |
| `GITHUB_PUSH_GUIDE.md` | 首次推送 GitHub 的操作步骤 | 一次性操作指引，已不再需要 |
| `PERFORMANCE_OPTIMIZATION_PLAN.md` | 性能优化计划 | 已完成，计划本身失效 |
| `PERFORMANCE_OPTIMIZATION_REPORT.md` | 性能优化结果报告 | 含主观提升倍数估算，无实测支撑 |
| `SUCCESS_REPORT.md` | 阶段性成功总结 | 结论性文档，无可复现数据 |

## 已删除（未归档）

| 文件 | 原因 |
|---|---|
| `FINAL_EVALUATION.md` | 内容已被 `docs/STATUS.md` 完整取代 |
| `FINAL_PROJECT_SCORE.md` | 评分表算术错误（列 25+22+23+21+21=112 却写 92，满分标 25×5 却以 /100 为分母）；覆盖率、测试数、跳过数均与实测不符；以未发布的库对标商业产品 |
| `NEXT_OPTIMIZATION_PLAN.md` | 被 `docs/IMPROVEMENT_PLAN.md` 取代，后者基于实测数据重写 |

---

## 归档不是删除

如需查证历史声明，可用 git 追溯：

```bash
git log --diff-filter=D --name-only -- '*.md' | head -50
git show <commit>:<path>
```
