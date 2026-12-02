# 功能改进进度报告

## ✅ 已完成：项目级指令加载 (Priority 1)

### 实现
在 `src/agent/system-prompt.ts` 中新增 `loadProjectInstructions()` 函数，从当前工作目录向上查找 `AGENTS.md` / `CODEYANG.md` / `CLAUDE.md`，并自动注入到 system prompt 中。

### 特性
- 🔍 自动从 cwd 向上查找项目级指令文件
- 📋 支持 3 种文件名：AGENTS.md > CODEYANG.md > CLAUDE.md（优先级递减）
- 🔄 无侵入式加载：找到就用，找不到不报错
- 📍 显示加载路径：在 prompt 中标注指令来自哪个文件
- 🧪 完整测试覆盖：7 个测试用例全部通过

### 文件变更
- **修改**: `src/agent/system-prompt.ts` - 新增 `loadProjectInstructions()`
- **修改**: `src/lib.ts` - 导出 `buildBaseSystemPrompt` 供外部使用
- **新增**: `src/agent/system-prompt.test.ts` - 测试文件（7 tests passing）

### 使用方式
在项目根目录创建任一文件：
```bash
# 方式 1: AGENTS.md（推荐）
echo "# Project Rules\n\nUse strict types" > AGENTS.md

# 方式 2: CODEYANG.md
echo "# CodeYang Config\n\nPrefer concise code" > CODEYANG.md

# 方式 3: CLAUDE.md
echo "# Claude Instructions\n\nBe helpful" > CLAUDE.md
```

CodeYang 启动时会自动加载并注入到 system prompt。

### 收益
- ✅ **团队协作**：项目约定可以版本控制，团队成员自动继承
- ✅ **自定义行为**：每个项目可以有自己的 AI 行为模式
- ✅ **零配置**：无需修改代码或环境变量，放文件即生效
- ✅ **继承性**：子目录会向上查找父目录的配置

---

## ✅ 已完成：多行输入支持 (Priority 2)

### 实现
在 `src/ui/CliUI.ts` 中实现反斜杠续行功能，支持跨行输入长提示词。

### 特性
- 🔄 **反斜杠续行**：行尾 `\` 表示继续输入下一行
- 📝 **可视化提示**：多行模式显示 `.. ` 提示符
- 🧹 **自动清理**：关闭或中断时清除未完成的输入
- 🔙 **向后兼容**：不使用 `\` 就是原有单行模式
- 🧪 **完整测试**：6 个测试用例全部通过

### 文件变更
- **修改**: `src/ui/CliUI.ts` - 新增多行输入逻辑
- **新增**: `src/ui/CliUI.multiline.test.ts` - 测试文件（6 tests passing）
- **新增**: `docs/MULTILINE_INPUT.md` - 使用文档

### 使用示例
```bash
-> Create a function that \
.. validates email addresses and \
.. returns true if valid, \
.. false otherwise
```

### 收益
- ✅ **长提示词**：分行编写复杂需求
- ✅ **更好可读性**：结构化输入
- ✅ **粘贴友好**：多行内容不会被截断
- ✅ **零学习成本**：Unix shell 风格，直觉易用

---

## 🔜 待实现改进

### 3. Edit/Write Diff 预览 (Priority 3)

**目标**: 在 `ask` 权限级别下，Edit/Write 操作先显示 unified diff 再确认

**实现方案**:
```typescript
// 1. 实现 unified diff 生成器
// src/utils/diff.ts - 使用 LCS 算法生成标准 diff 格式

// 2. 在 EditTool.ts 中集成
async execute(context: ToolContext, params: EditParams) {
  const oldContent = await readFile(params.file_path);
  const newContent = applyEdit(oldContent, params);
  
  // 显示 diff 预览
  const diff = generateUnifiedDiff(oldContent, newContent, params.file_path);
  console.log(diff);
  
  // 通过现有权限系统确认
  // 权限系统已经处理了 ask/allow/deny
  
  await writeFile(params.file_path, newContent);
}
```

**技术要点**:
- 实现简单的 LCS (Longest Common Subsequence) diff 算法
- 生成彩色 unified diff 输出（picocolors）
- 集成到现有的权限确认流程
- 对于大文件，只显示变更部分（带上下文）

**预期收益**:
- ✅ 修改前可预览具体变更
- ✅ 减少误操作风险
- ✅ 更好的可审查性
- ✅ 类似 git diff 的直观体验

**预计工时**: 2-3 小时

**状态**: 📋 待实现
- diff 算法原型已创建但需要完善
- 需要正确实现 LCS 和 chunk 分组
- 建议使用成熟的 diff 库（如 `diff` npm package）以节省时间

---

## ✅ 已完成：Edit/Write Diff 预览 (Priority 3)

### 实现
使用成熟的 `diff` npm 包生成 unified diff，在 Edit 和 Write 操作前自动显示彩色 diff 预览。

### 特性
- 🎨 **彩色 diff**：红色删除、绿色添加、灰色上下文
- 📊 **标准格式**：使用 unified diff 格式，类似 `git diff`
- 🔧 **可配置**：通过 `CODEYANG_DIFF_PREVIEW` 环境变量控制
- 🎯 **智能显示**：只在修改已存在文件时显示
- 🧪 **完整测试**：6 个测试用例全部通过

### 文件变更
- **新增**: `src/utils/diffPreview.ts` - Diff 生成和显示
- **新增**: `src/utils/diffPreview.test.ts` - 测试文件（6 tests passing）
- **修改**: `src/tools/EditTool.ts` - 集成 diff 预览
- **修改**: `src/tools/WriteTool.ts` - 集成 diff 预览
- **修改**: `src/config/env.ts` - 添加 CODEYANG_DIFF_PREVIEW 环境变量
- **新增**: `docs/DIFF_PREVIEW.md` - 使用文档
- **依赖**: 新增 `diff` 和 `@types/diff` 包

### 使用示例
```bash
# Edit 操作自动显示 diff
📝 Preview of changes:
--- src/example.ts
+++ src/example.ts
@@ -10,7 +10,7 @@
 function greet(name: string) {
-  return "Hello";
+  return `Hello, ${name}`;
 }
```

### 配置
```bash
# 禁用 diff 预览（默认启用）
CODEYANG_DIFF_PREVIEW=false
```

### 收益
- ✅ **预览变更**：修改前看到具体改动
- ✅ **减少误操作**：发现问题可以及时停止
- ✅ **更好审查性**：类似 git diff 的直观体验
- ✅ **团队友好**：标准 diff 格式易于理解

---

## 📊 总体进度

| 改进项 | 优先级 | 状态 | 预计收益 | 实际工时 |
|--------|--------|------|----------|----------|
| 项目级指令加载 | P1 | ✅ 完成 | 高 | 0.5天 |
| 多行输入支持 | P2 | ✅ 完成 | 中 | 0.5天 |
| Edit/Write Diff | P3 | ✅ 完成 | 中 | 0.5天 |

**总计**: 3/3 完成，1.5 天

---

**目标**: 支持多行输入，提升复杂指令的输入体验

**实现方案**:
```typescript
// src/ui/CliUI.ts 中实现

// 方式 1: 反斜杠续行
// 用户输入: "Create a function that \<Enter>
//           does something complex"
// 检测末尾 \ 则继续接收下一行

// 方式 2: Alt+Enter 提交
// 用户按 Enter 时不立即提交，按 Alt+Enter 才提交完整输入
// 需要切换到 raw mode 监听组合键
```

**技术要点**:
- 在 `CliUI.constructor()` 中启用 raw mode
- 监听 `\` 续行符或 Alt+Enter 组合键
- 累积多行输入到 buffer
- 保持现有单行快捷输入体验

**预期收益**:
- ✅ 长提示词可以分行编写
- ✅ 粘贴多行内容不会被截断
- ✅ 更好的可读性和可编辑性

**预计工时**: 3-4 小时

---

### 3. Edit/Write Diff 预览 (Priority 3)

**目标**: 在 `ask` 权限级别下，Edit/Write 操作先显示 unified diff 再确认

**实现方案**:
```typescript
// src/tools/EditTool.ts 中实现

async execute(context: ToolContext, params: EditParams) {
  const { file, oldContent } = loadFile(params.file_path);
  const newContent = applyEdit(oldContent, params.old_string, params.new_string);
  
  if (context.permissionLevel === 'ask') {
    const diff = generateUnifiedDiff(oldContent, newContent);
    console.log(diff); // 显示差异
    const confirmed = await askConfirmation('Apply this change?');
    if (!confirmed) return { success: false, output: 'User cancelled' };
  }
  
  writeFile(params.file_path, newContent);
  return { success: true };
}
```

**技术要点**:
- 使用现有的 `snapshot` 层的 `oldContent`
- 生成 unified diff（可用 `diff` 库或简单实现）
- 集成到现有的权限确认流程
- 彩色 diff 输出（picocolors）

**预期收益**:
- ✅ 修改前可预览具体变更
- ✅ 减少误操作风险
- ✅ 更好的可审查性

**预计工时**: 2-3 小时

---

## 📊 总体进度

| 改进项 | 优先级 | 状态 | 预计收益 | 工时 |
|--------|--------|------|----------|------|
| 项目级指令加载 | P1 | ✅ 完成 | 高 | 0.5天 (已完成) |
| 多行输入支持 | P2 | 📋 待办 | 中 | 0.5天 |
| Edit/Write Diff | P3 | 📋 待办 | 中 | 0.5天 |

**总预计工时**: 1.5 天（已完成 0.5 天，剩余 1 天）

---

## 🎯 下一步行动

1. ✅ **项目级指令加载** - 已完成，可立即使用
2. ⏭️ 实现多行输入支持（下一个任务）
3. ⏭️ 实现 Edit/Write Diff 预览

---

**更新时间**: 2024-11-30 17:15  
**完成者**: Claude (Opus 5.5)
