# 🚀 CodeYang 快速开始指南

5 分钟快速上手 CodeYang - AI 编码助手

---

## 📦 安装

### 方式 1: 通过 npm 安装（推荐）

```bash
npm install -g codeyang
```

### 方式 2: 从源码安装

```bash
git clone https://github.com/davidjlyoung1985-byte/codeyang.git
cd codeyang
npm install
npm run build
npm link
```

---

## ⚙️ 配置

### 1. 设置 API 密钥

CodeYang 支持多个 LLM 提供商，选择其一配置：

```bash
# Anthropic (推荐)
export ANTHROPIC_API_KEY=sk-ant-...

# OpenAI
export OPENAI_API_KEY=sk-...

# DeepSeek
export DEEPSEEK_API_KEY=sk-...
```

### 2. 运行设置向导

```bash
codeyang-setup
```

向导将帮助你：
- 选择 LLM 提供商
- 配置 API 密钥
- 设置权限模式
- 选择工作目录

---

## 🎯 基本使用

### CLI 模式（交互式）

```bash
# 启动 CodeYang
codeyang

# 现在你可以输入任务
> 创建一个 Express API 服务器

> 分析 src/ 目录下的代码质量

> 修复所有 TypeScript 错误
```

### 编程模式

创建 `example.js`:

```javascript
import { Agent } from 'codeyang';

const agent = new Agent({
  provider: 'anthropic',
  model: 'claude-opus-5',
});

// 执行任务
const result = await agent.run('创建一个 React 组件');
console.log(result);
```

运行：

```bash
node example.js
```

---

## 🛠️ 常用命令

### CLI 命令

```bash
# 运行命令
codeyang

# 运行 Web 界面
codeyang-web

# 运行设置向导
codeyang-setup

# 显示帮助
codeyang --help

# 显示版本
codeyang --version
```

### 交互式命令

在 CodeYang CLI 中：

```bash
# 文件操作
/read src/index.ts           # 读取文件
/edit src/index.ts           # 编辑文件

# Git 操作
/git status                  # Git 状态
/git commit                  # 提交更改

# 代码质量
/review src/                 # 代码审查
/fix                         # 修复 lint 错误

# 会话管理
/save                        # 保存会话
/load                        # 加载会话
/clear                       # 清除会话

# 系统命令
/help                        # 显示帮助
/exit                        # 退出
```

---

## 📝 示例任务

### 1. 创建新项目

```
创建一个 TypeScript + Express 项目，包含：
- 用户认证 API
- JWT token 验证
- PostgreSQL 数据库连接
- 完整的测试用例
```

### 2. 代码审查

```
审查 src/api/ 目录，检查：
- 类型安全问题
- 安全漏洞
- 性能问题
- 代码规范
```

### 3. Bug 修复

```
修复以下错误：
1. 运行 npm test 看到的测试失败
2. TypeScript 编译错误
3. ESLint 警告
```

### 4. 重构代码

```
重构 src/legacy/ 目录：
- 转换为 TypeScript
- 使用 async/await 替代回调
- 添加类型注解
- 添加单元测试
```

---

## 🔒 权限模式

CodeYang 提供三种权限模式：

### Auto（自动模式）

自动批准所有操作，适合开发环境。

```bash
codeyang --permission auto
```

### Prompt（提示模式）- 推荐

每次操作前询问确认。

```bash
codeyang --permission prompt  # 默认
```

### Reject（拒绝模式）

拒绝所有需要权限的操作，只读模式。

```bash
codeyang --permission reject
```

---

## 🎨 Web 控制台

基于 WebSocket 的本地 Web 控制台（React 前端 + Node 服务端）：

```bash
# 构建前端到 dist-web/client
npm run web:build

# 启动服务（默认 127.0.0.1:3001；登录令牌默认为你的 DeepSeek API Key）
npm run web:server

# 浏览器打开 http://127.0.0.1:3001 并粘贴 DeepSeek API Key，
# 或直接访问 http://127.0.0.1:3001/?token=<DeepSeek API Key>
# 如需单独的访问令牌，可设置 CODEYANG_WEB_TOKEN=<令牌> 后再启动

# 开发模式（Vite dev server + 服务端）
npm run web:dev
```

功能：
- 流式对话输出
- 工具调用与结果展示（可展开 args / output，错误标红）
- 权限确认（`ask` 级操作在页面中选择 允许一次 / 本会话始终允许 / 拒绝）
- Agent 提问（选项按钮或文本回答）
- 会话列表与历史加载（`~/.codeyang/sessions`）
- 取消运行、新建会话、更换令牌

> 另一个入口 `codeyang-web`（`src/web-server.ts`，默认端口 3000）提供 SSE 的
> `/api/chat` 与 `/wps` 页面，供 WPS 加载项使用。

---

## 🔧 配置文件

创建 `.codeyangrc.json`:

```json
{
  "provider": "anthropic",
  "model": "claude-opus-5",
  "permissionMode": "prompt",
  "workingDir": ".",
  "sessionFile": ".codeyang/session.json",
  "tools": {
    "enabled": ["Read", "Write", "Bash", "Git"],
    "disabled": ["Delete"]
  }
}
```

---

## 🎓 进阶功能

### 1. 自定义工具

```javascript
import { Agent } from 'codeyang';

const agent = new Agent();

// 添加自定义工具
agent.addTool({
  name: 'custom_deploy',
  description: '部署应用到服务器',
  input_schema: {
    type: 'object',
    properties: {
      environment: { type: 'string' }
    }
  },
  handler: async ({ environment }) => {
    // 部署逻辑
    return `Deployed to ${environment}`;
  }
});
```

### 2. 会话持久化

```javascript
const agent = new Agent({
  sessionFile: '.codeyang/my-session.json'
});

// 加载上次会话
await agent.loadSession();

// 继续工作...
await agent.run('继续上次的任务');

// 保存会话
await agent.saveSession();
```

### 3. 流式输出

```javascript
await agent.runStreaming('长时间任务', (chunk) => {
  process.stdout.write(chunk);
});
```

---

## 🐛 故障排除

### API 密钥未设置

```
Error: No API key found
```

**解决方案**：
```bash
export ANTHROPIC_API_KEY=sk-ant-...
# 或运行 codeyang-setup
```

### 权限被拒绝

```
Error: Permission denied
```

**解决方案**：
```bash
codeyang --permission auto
# 或在提示时选择允许
```

### 网络连接错误

```
Error: Failed to connect to API
```

**解决方案**：
- 检查网络连接
- 检查代理设置
- 验证 API 密钥

---

## 📚 下一步

- 📖 [完整 API 文档](./API_REFERENCE.md)
- 🏗️ [架构设计](./architecture.md)
- 🔒 [安全指南](./SECURITY.md)
- 💡 [最佳实践](./BEST_PRACTICES.md)

---

## 🤝 获取帮助

- **GitHub Issues**: https://github.com/davidjlyoung1985-byte/codeyang/issues
- **文档**: https://github.com/davidjlyoung1985-byte/codeyang/tree/master/docs
- **示例**: https://github.com/davidjlyoung1985-byte/codeyang/tree/master/examples

---

## ✨ 提示技巧

### 1. 明确任务目标

❌ 不好：
```
改进代码
```

✅ 好：
```
重构 src/api/users.ts，使用 TypeScript 类型注解，
添加输入验证，提取重复逻辑到工具函数
```

### 2. 提供上下文

```
我在开发一个 Express API，使用 PostgreSQL 数据库。
请创建一个用户注册端点，包含：
- 邮箱验证
- 密码哈希（bcrypt）
- 返回 JWT token
```

### 3. 分步执行

```
步骤 1: 分析现有代码结构
步骤 2: 创建新的模块
步骤 3: 添加测试
步骤 4: 更新文档
```

---

**开始使用 CodeYang，让 AI 成为你的编码伙伴！** 🚀
