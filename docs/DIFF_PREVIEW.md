# Edit/Write Diff 预览功能

## 功能描述

在执行 Edit 或 Write 操作修改文件时，CodeYang 会自动显示 unified diff 预览，让你在实际写入前看到具体的变更内容。

## 功能特性

✅ **自动预览**：修改文件前自动显示 diff  
✅ **彩色输出**：红色删除行、绿色添加行、灰色上下文  
✅ **标准格式**：使用 unified diff 格式，类似 `git diff`  
✅ **可配置**：可通过环境变量关闭  

## 使用示例

### Edit 操作

```bash
# 当 AI 执行 Edit 时，会先显示：

📝 Preview of changes:

--- src/example.ts
+++ src/example.ts
@@ -10,7 +10,7 @@
 function greet(name: string) {
-  return "Hello";
+  return `Hello, ${name}`;
 }

# 然后执行实际的文件修改
```

### Write 操作

```bash
# 当 AI 修改已存在的文件时：

📝 Preview of changes:

--- config.json
+++ config.json
@@ -1,5 +1,6 @@
 {
   "version": "1.0.0",
+  "debug": true,
   "features": []
 }

# 然后写入文件
```

## 预览内容说明

Diff 输出包含以下元素：

- **文件头**：`--- 文件名` 和 `+++ 文件名`（黄色高亮）
- **块头**：`@@ -行号,行数 +行号,行数 @@`（青色）
- **删除行**：以 `-` 开头（红色）
- **添加行**：以 `+` 开头（绿色）
- **上下文**：未修改的行（灰色）

## 配置选项

### 禁用 diff 预览

如果你不需要预览，可以通过环境变量关闭：

```bash
# 在 .env 文件中
CODEYANG_DIFF_PREVIEW=false

# 或在命令行中
export CODEYANG_DIFF_PREVIEW=false
node dist/index.js
```

### 默认行为

- **默认**：启用（`CODEYANG_DIFF_PREVIEW` 未设置或不为 `false`）
- **新文件创建**：不显示 diff（因为没有旧内容）
- **文件读取失败**：跳过预览，直接执行操作

## 技术细节

### 实现

- 使用 `diff` npm 包生成标准 unified diff
- 显示 3 行上下文（前后各 3 行）
- 彩色输出使用 `picocolors` 库

### 性能

- Diff 计算采用高效算法（Myers diff）
- 只在实际修改文件时才生成 diff
- 对大文件友好（只显示变更部分）

### 适用范围

- ✅ **Edit 工具**：所有单次和批量替换操作
- ✅ **Write 工具**：覆盖已存在的文件时
- ❌ **新文件**：Write 创建新文件时不显示（无旧内容）
- ❌ **Delete 工具**：删除操作不显示 diff

## 与权限系统的关系

Diff 预览与权限系统独立：

- **权限系统**：控制是否需要用户确认（ask/allow/deny）
- **Diff 预览**：在实际修改前展示变更内容

两者配合使用时：
1. 显示 diff 预览
2. （如果需要）询问用户确认
3. 执行实际的文件修改

## 示例场景

### 场景 1：代码重构

```
用户: 把所有的 var 改成 const

AI 执行 Edit 时显示：
📝 Preview of changes:
--- app.js
+++ app.js
@@ -1,3 +1,3 @@
-var count = 0;
-var name = 'test';
+const count = 0;
+const name = 'test';

然后执行修改
```

### 场景 2：配置更新

```
用户: 在 package.json 中添加 debug script

AI 执行 Write 时显示：
📝 Preview of changes:
--- package.json
+++ package.json
@@ -5,6 +5,7 @@
   "scripts": {
     "start": "node index.js",
+    "debug": "node --inspect index.js",
     "test": "jest"
   }

然后写入文件
```

## 故障排除

### Q: 为什么没有看到 diff 预览？

A: 可能的原因：
1. 创建新文件（新文件没有旧内容）
2. 环境变量 `CODEYANG_DIFF_PREVIEW=false`
3. 文件读取失败（权限问题）

### Q: Diff 预览太长怎么办？

A: Diff 只显示变更部分加上下文（前后各 3 行），大文件不会显示全部内容。

### Q: 可以调整上下文行数吗？

A: 目前固定为 3 行，如需修改请编辑 `src/utils/diffPreview.ts` 中的 `context` 参数。

---

**实现版本**: v2.0.2+  
**测试覆盖**: 6 个测试用例全部通过  
**依赖**: `diff` npm package
