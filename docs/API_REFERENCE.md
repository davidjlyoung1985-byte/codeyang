# CodeYang API 参考文档

**版本**: 2.0.1  
**生成时间**: 2024-12-08  
**文档状态**: ✅ 自动生成

---

## 📚 文档导航

### 快速开始
- [安装指南](./QUICKSTART.md)
- [基本用法](#基本用法)
- [配置说明](#配置)

### 核心 API
- [Agent API](#agent-api) - 核心 AI Agent 类
- [Tools API](#tools-api) - 85+ 内置工具
- [LLM Client](#llm-client) - 多提供商 LLM 集成
- [Permission System](#permission-system) - 权限管理

### 高级功能
- [Sandbox](#sandbox) - 沙箱隔离
- [Circuit Breaker](#circuit-breaker) - 熔断器
- [Tracing](#tracing) - 追踪系统
- [MCP Integration](#mcp-integration) - MCP 协议支持

---

## 基本用法

### 安装

```bash
npm install codeyang
```

### 快速开始

```typescript
import { Agent, tools } from 'codeyang';

// 创建 Agent 实例
const agent = new Agent({
  provider: 'anthropic',
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: 'claude-opus-5',
});

// 运行任务
const result = await agent.run('分析 src/ 目录下的代码');
console.log(result);
```

---

## Agent API

### 类：`Agent`

核心 AI Agent 类，提供完整的 AI 编码能力。

#### 构造函数

```typescript
constructor(config: AgentConfig)
```

**参数**:
- `config: AgentConfig` - Agent 配置对象
  - `provider?: 'anthropic' | 'openai' | 'deepseek'` - LLM 提供商（默认：'anthropic'）
  - `apiKey?: string` - API 密钥
  - `model?: string` - 模型名称
  - `workingDir?: string` - 工作目录
  - `permissionMode?: PermissionMode` - 权限模式
  - `sessionFile?: string` - 会话文件路径

**示例**:

```typescript
const agent = new Agent({
  provider: 'anthropic',
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: 'claude-opus-5',
  workingDir: process.cwd(),
  permissionMode: 'prompt'  // 'auto' | 'prompt' | 'reject'
});
```

#### 主要方法

##### `run(prompt: string): Promise<string>`

执行一个 AI 任务。

**参数**:
- `prompt: string` - 任务描述

**返回**: `Promise<string>` - 执行结果

**示例**:

```typescript
const result = await agent.run('创建一个 React 组件');
```

##### `runStreaming(prompt: string, onChunk: (chunk: string) => void): Promise<void>`

流式执行任务，实时返回结果。

**参数**:
- `prompt: string` - 任务描述
- `onChunk: (chunk: string) => void` - 处理每个数据块的回调

**示例**:

```typescript
await agent.runStreaming('分析代码', (chunk) => {
  process.stdout.write(chunk);
});
```

##### `addTool(tool: ToolDefinition): void`

添加自定义工具。

**参数**:
- `tool: ToolDefinition` - 工具定义

**示例**:

```typescript
agent.addTool({
  name: 'custom_tool',
  description: '自定义工具',
  input_schema: {
    type: 'object',
    properties: {
      input: { type: 'string' }
    },
    required: ['input']
  },
  handler: async (input) => {
    return `处理: ${input}`;
  }
});
```

##### `getTools(): ToolDefinition[]`

获取所有可用工具列表。

**返回**: `ToolDefinition[]` - 工具定义数组

##### `saveSession(): Promise<void>`

保存当前会话状态。

##### `loadSession(): Promise<void>`

加载保存的会话状态。

---

## Tools API

CodeYang 内置 85+ 个工具，涵盖文件操作、Shell 执行、Git 管理等。

### 文件操作工具

#### `Read`

读取文件内容。

**输入**:
```typescript
{
  file_path: string;      // 文件路径
  offset?: number;        // 起始行号
  limit?: number;         // 读取行数
}
```

**示例**:
```typescript
const result = await agent.run('读取 src/index.ts 文件');
```

#### `Write`

写入文件。

**输入**:
```typescript
{
  file_path: string;      // 文件路径
  content: string;        // 文件内容
}
```

#### `Edit`

编辑文件（精确字符串替换）。

**输入**:
```typescript
{
  file_path: string;      // 文件路径
  old_string: string;     // 要替换的字符串
  new_string: string;     // 新字符串
}
```

#### `Delete`

删除文件或目录。

**输入**:
```typescript
{
  path: string;           // 路径
}
```

### Shell 工具

#### `Bash` / `PowerShell`

执行 Shell 命令。

**输入**:
```typescript
{
  command: string;        // 命令
  timeout?: number;       // 超时时间（毫秒）
  run_in_background?: boolean;  // 后台运行
}
```

**示例**:
```typescript
await agent.run('运行 npm test');
```

### Git 工具

#### `Git`

执行 Git 操作。

**支持的操作**:
- `status` - 查看状态
- `diff` - 查看差异
- `commit` - 提交更改
- `push` - 推送到远程
- `pull` - 拉取更新
- `branch` - 分支管理
- `log` - 查看日志

**示例**:
```typescript
await agent.run('提交所有更改并推送到 GitHub');
```

### 网络工具

#### `NetworkTool`

发送 HTTP 请求。

**输入**:
```typescript
{
  url: string;            // URL
  method?: string;        // HTTP 方法
  headers?: object;       // 请求头
  body?: string;          // 请求体
}
```

---

## LLM Client

### 类：`LLMClient`

多提供商 LLM 客户端。

#### 创建客户端

```typescript
import { createLLMClient } from 'codeyang';

const client = createLLMClient('anthropic', {
  apiKey: process.env.ANTHROPIC_API_KEY
});
```

#### 支持的提供商

- **Anthropic** - Claude 系列模型
- **OpenAI** - GPT 系列模型
- **DeepSeek** - DeepSeek 模型

#### 方法

##### `chat(params): Promise<ChatResponse>`

发送聊天请求。

**参数**:
```typescript
{
  model: string;
  messages: Message[];
  tools?: ToolDefinition[];
  max_tokens?: number;
  temperature?: number;
}
```

##### `stream(params): AsyncIterator<StreamEvent>`

流式聊天。

---

## Permission System

### 权限模式

CodeYang 提供三种权限模式：

1. **auto** - 自动批准所有操作
2. **prompt** - 每次操作前提示用户
3. **reject** - 拒绝所有需要权限的操作

### 配置权限

```typescript
const agent = new Agent({
  permissionMode: 'prompt',  // 推荐用于生产环境
});
```

### 自定义权限规则

```typescript
import { setPermissionRule } from 'codeyang';

// 允许读取任何文件
setPermissionRule('Read', () => true);

// 拒绝删除操作
setPermissionRule('Delete', () => false);

// 条件允许
setPermissionRule('Bash', (input) => {
  return !input.command.includes('rm -rf');
});
```

---

## Sandbox

### 沙箱模式

CodeYang 支持沙箱隔离，提供安全的执行环境。

```typescript
import { createSandbox } from 'codeyang';

const sandbox = await createSandbox({
  platform: 'docker',  // 或 'wsl', 'vm'
  image: 'node:18',
});

await sandbox.run('npm install');
await sandbox.destroy();
```

---

## Circuit Breaker

### 熔断器

防止级联故障，自动熔断失败的服务。

```typescript
const agent = new Agent({
  circuitBreaker: {
    enabled: true,
    threshold: 5,         // 失败阈值
    timeout: 60000,       // 超时时间
    resetTimeout: 30000,  // 重置时间
  }
});
```

---

## Tracing

### 追踪系统

追踪和分析 Agent 的执行过程。

```typescript
import { enableTracing, getTracer } from 'codeyang';

enableTracing();

const tracer = getTracer();
const spans = tracer.getSpans();

console.log('Total spans:', spans.length);
```

---

## MCP Integration

### Model Context Protocol 支持

CodeYang 支持 MCP 协议，可以集成外部工具。

```typescript
import { McpManager } from 'codeyang';

const mcpManager = new McpManager();

// 添加 MCP 服务器
await mcpManager.addServer('my-server', {
  command: 'node',
  args: ['server.js'],
});

// 使用 MCP 工具
await agent.run('使用 my-server 的工具处理数据');
```

---

## 配置

### 配置文件

CodeYang 支持多种配置方式：

1. **环境变量**

```bash
export ANTHROPIC_API_KEY=sk-...
export OPENAI_API_KEY=sk-...
export DEEPSEEK_API_KEY=sk-...
```

2. **配置文件** (`.codeyangrc.json`)

```json
{
  "provider": "anthropic",
  "model": "claude-opus-5",
  "permissionMode": "prompt",
  "workingDir": ".",
  "sessionFile": ".codeyang/session.json"
}
```

3. **代码配置**

```typescript
const agent = new Agent({
  provider: 'anthropic',
  apiKey: 'sk-...',
  model: 'claude-opus-5',
});
```

---

## 类型定义

### AgentConfig

```typescript
interface AgentConfig {
  provider?: 'anthropic' | 'openai' | 'deepseek';
  apiKey?: string;
  model?: string;
  workingDir?: string;
  permissionMode?: 'auto' | 'prompt' | 'reject';
  sessionFile?: string;
  tools?: ToolDefinition[];
  circuitBreaker?: CircuitBreakerConfig;
  tracing?: boolean;
}
```

### ToolDefinition

```typescript
interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
  handler?: (input: any) => Promise<any>;
}
```

### Message

```typescript
interface Message {
  role: 'user' | 'assistant';
  content: string | MessageContent[];
}
```

---

## 错误处理

### CodeYangError

所有 CodeYang 错误都继承自 `CodeYangError`。

```typescript
import { CodeYangError, ErrorCode } from 'codeyang';

try {
  await agent.run('任务');
} catch (error) {
  if (error instanceof CodeYangError) {
    console.error('错误代码:', error.code);
    console.error('错误消息:', error.message);
    console.error('错误上下文:', error.context);
  }
}
```

### 错误代码

- `TOOL_ERROR` - 工具执行错误
- `PERMISSION_DENIED` - 权限被拒绝
- `API_ERROR` - API 调用错误
- `TIMEOUT` - 超时错误
- `SANDBOX_ERROR` - 沙箱错误

---

## 最佳实践

### 1. 使用会话持久化

```typescript
const agent = new Agent({
  sessionFile: '.codeyang/session.json'
});

// 自动保存和恢复会话
await agent.loadSession();
await agent.run('继续上次的任务');
await agent.saveSession();
```

### 2. 合理设置权限模式

```typescript
// 开发环境
const devAgent = new Agent({
  permissionMode: 'auto'
});

// 生产环境
const prodAgent = new Agent({
  permissionMode: 'prompt'  // 或 'reject'
});
```

### 3. 使用流式输出

```typescript
await agent.runStreaming('长时间任务', (chunk) => {
  process.stdout.write(chunk);  // 实时显示进度
});
```

### 4. 错误重试

```typescript
async function runWithRetry(prompt: string, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await agent.run(prompt);
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}
```

---

## 高级示例

### 自定义工具集成

```typescript
import { Agent, ToolDefinition } from 'codeyang';

const customTool: ToolDefinition = {
  name: 'database_query',
  description: '查询数据库',
  input_schema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'SQL 查询' }
    },
    required: ['query']
  },
  handler: async ({ query }) => {
    // 执行数据库查询
    const result = await db.query(query);
    return JSON.stringify(result);
  }
};

const agent = new Agent();
agent.addTool(customTool);
```

### 多 Agent 协作

```typescript
const coder = new Agent({ model: 'claude-opus-5' });
const reviewer = new Agent({ model: 'claude-sonnet-5' });

// Agent 1: 编写代码
const code = await coder.run('创建一个用户认证模块');

// Agent 2: 审查代码
const review = await reviewer.run(`审查以下代码:\n${code}`);
```

---

## 资源链接

- 📖 [完整 API 文档](./api/README.md) - TypeDoc 生成的详细 API
- 🚀 [快速开始](./QUICKSTART.md) - 5 分钟快速上手
- 🏗️ [架构设计](./architecture.md) - 系统架构说明
- 🔒 [安全指南](./SECURITY.md) - 安全最佳实践
- 📝 [更新日志](./CHANGELOG.md) - 版本更新记录

---

## 获取帮助

- **GitHub Issues**: https://github.com/davidjlyoung1985-byte/codeyang/issues
- **GitHub Discussions**: https://github.com/davidjlyoung1985-byte/codeyang/discussions
- **Email**: davidjlyoung1985@gmail.com

---

**文档版本**: 2.0.1  
**最后更新**: 2024-12-08  
**维护者**: CodeYang Team
