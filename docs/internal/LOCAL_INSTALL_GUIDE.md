# CodeYang 本地安装和测试指南

## 安装步骤

### 1. 确认环境
```bash
# 检查 Node.js 版本（需要 >= 18）
node --version

# 确认在项目根目录
pwd  # 应该显示 /c/Users/Ehua/codeyang
```

### 2. 安装依赖
```bash
# 清理旧的依赖（如果需要）
rm -rf node_modules package-lock.json

# 安装所有依赖
npm install
```

### 3. 构建项目
```bash
# 构建
npm run build

# 验证构建成功
ls -lh dist/
```

### 4. 运行测试
```bash
# 运行所有测试
npm test

# 应该看到：
# Test Files  155 passed (155)
# Tests       3011 passed | 7 skipped (3018)
```

### 5. 验证可执行
```bash
# 检查版本
node dist/index.js --version
# 输出：CodeYang v2.0.1

# 查看帮助
node dist/index.js --help
```

---

## 测试新功能

### 功能 1: 项目级指令加载

```bash
# 创建项目配置文件
cat > AGENTS.md << 'EOF'
# Project Instructions

## Code Style
- Use TypeScript strict mode
- Prefer async/await over callbacks

## Testing
- Write tests for all new features
- Maintain >75% coverage
EOF

# 启动 CodeYang（会自动加载 AGENTS.md）
node dist/index.js
```

**验证方法**：
- 启动时 AI 会遵循 AGENTS.md 中的规则
- 在对话中询问 AI 项目规则，它应该知道

---

### 功能 2: 多行输入

```bash
# 启动 CodeYang
node dist/index.js

# 在提示符下输入（按 Enter 后继续）：
-> Create a function that \
.. validates email addresses and \
.. returns true if valid, \
.. false otherwise

# 三行会被合并成一个完整的指令
```

**提示**：
- 行尾输入 `\` 表示继续下一行
- 多行模式显示 `.. ` 提示符
- 最后一行不加 `\` 即可提交

---

### 功能 3: Diff 预览

```bash
# 启动 CodeYang
node dist/index.js

# 要求 AI 修改文件
-> Edit README.md, change "v2.0.1" to "v2.0.2"

# 应该会看到：
📝 Preview of changes:
--- README.md
+++ README.md
@@ -1,1 +1,1 @@
-v2.0.1
+v2.0.2

# 然后执行实际修改
```

**配置**：
```bash
# 禁用 diff 预览（如果不需要）
export CODEYANG_DIFF_PREVIEW=false
node dist/index.js

# 或在 .env 文件中：
echo "CODEYANG_DIFF_PREVIEW=false" >> .env
```

---

## 快速测试脚本

运行自动化测试脚本：

```bash
node test-features.mjs
```

应该输出：
```
🧪 Testing CodeYang New Features

1️⃣  Testing project-level instruction loading...
   ✅ System prompt loaded successfully
   ℹ️  No project instruction file (this is OK)

2️⃣  Testing diff preview generation...
   ✅ Diff preview generation works

3️⃣  Testing environment variable...
   ✅ CODEYANG_DIFF_PREVIEW: enabled (default)

4️⃣  Multiline input support...
   ✅ Multiline input is integrated in CliUI
   ℹ️  Use \ at end of line to continue input

📊 Summary:
   • Project-level instructions: ✅ Implemented
   • Multiline input: ✅ Implemented
   • Diff preview: ✅ Implemented
   • Tests: 3018 total (3011 passing, 7 skipped)

✨ All features are ready to use!
```

---

## 常见问题

### Q: 构建失败怎么办？
```bash
# 清理并重新安装
rm -rf node_modules dist package-lock.json
npm install
npm run build
```

### Q: 测试失败怎么办？
```bash
# 运行类型检查
npm run check

# 运行 lint
npm run lint

# 单独运行失败的测试
npm test -- <test-file-name>
```

### Q: 如何全局安装？
```bash
# 在项目目录中
npm link

# 然后可以直接使用
codeyang --version
```

### Q: 如何卸载？
```bash
# 如果使用了 npm link
npm unlink codeyang

# 清理构建产物
npm run clean  # 如果有这个命令
rm -rf dist
```

---

## 下一步

✅ 本地测试通过后，建议：
1. 创建 GitHub Pull Request
2. 合并到主分支
3. 发布到 npm: `npm publish`

---

**更新时间**: 2024-11-30  
**版本**: v2.0.1  
**新功能**: 3 个 (项目指令、多行输入、Diff 预览)
