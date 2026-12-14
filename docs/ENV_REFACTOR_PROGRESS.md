# 环境变量统一管理重构进展

## 目标
将432处`process.env`直接访问重构为类型安全的envReader

## 已完成的重构

### 核心配置模块 ✅
- [x] `src/config/index.ts` (25处)
  - 替换所有`process.env`为`envString/envInt/envBool/envList/envSecret`
  - 移除了手动的parseIntEnv和parseFloatEnv函数
  - 使用统一的类型化访问器
  - 修复了2个测试用例以适应新的错误消息

### Agent模块 ✅
- [x] `src/agent/core/streaming.ts` (2处)
  - `STREAM_TIMEOUT_MS`: 使用`envInt()`
  - Debug日志: 使用`envBool()`

- [x] `src/agent/AgentContextManager.ts` (1处)
  - Debug日志: 使用`envBool()`

- [x] `src/agent/AgentToolExecutor.ts` (1处)
  - Debug日志: 使用`envBool()`

- [x] `src/agent/AgentUtils.ts` (1处)
  - Debug日志: 使用`envBool()`

### 工具模块 ✅
- [x] `src/utils/debug.ts` (4处)
  - `DEBUG_ENABLED`: 使用`envBool()`
  - `DEBUG_FILTER`: 使用`envList()`
  - 注意：保留了setDebugMode中的process.env赋值（测试需要）

- [x] `src/tools/BashTool.ts` (7处)
  - `DENY_LIST`: 使用`envList()`
  - `MAX_OUTPUT_BYTES`: 使用`envInt()`
  - `timeoutSecs`: 使用`envInt()`
  - `blockNetwork`: 使用`envBool()`
  - 保留了2处需要传递完整环境的`process.env`

- [x] `src/tools/WriteTool.ts` (1处)
  - `DIFF_PREVIEW_ENABLED`: 使用`envBool()`

- [x] `src/tools/EditTool.ts` (1处)
  - `DIFF_PREVIEW_ENABLED`: 使用`envBool()`

## 待重构的文件

### 高优先级（工具相关）
- [x] `src/tools/BashTool.ts` (7处) ✅
- [x] `src/tools/WriteTool.ts` (1处) ✅
- [x] `src/tools/EditTool.ts` (1处) ✅
- [ ] `src/tools/GitHubTool.test.ts` (3处) - 测试文件，可保留

### 中优先级（其他核心模块）
- [ ] `src/agent/core/types.ts` (1处)
- [ ] `src/utils/paths.ts` (1处)
- [ ] `src/utils/dotenv.ts` (1处)
- [ ] `src/utils/sessionStore.ts` (1处)
- [ ] `src/web-server.test.ts` (1处)

### 低优先级（测试文件）
测试文件中的`process.env`赋值通常用于设置测试环境，可以保留：
- `src/config/index.test.ts` (24处) - 测试用例设置
- `src/index.test.ts` (18处) - 测试用例设置
- `src/utils/debug.test.ts` (8处) - 测试用例设置
- `src/sandbox/*test.ts` - 测试用例设置
- `src/agent/AgentContextManager.test.ts` - 测试用例设置

## 重构统计

| 状态 | 文件数 | process.env使用次数 |
|------|--------|-------------------|
| ✅ 已完成 | 9 | ~43处 |
| 🔄 进行中 | 0 | 0处 |
| ⏳ 待处理 | ~10 | ~370处 |
| 📝 测试文件（可保留） | ~10 | ~70处 |

## 重构原则

### 1. 使用正确的访问器
```typescript
// ❌ 错误
const timeout = Number(process.env.CODEYANG_TIMEOUT) || 3000;

// ✅ 正确
const timeout = envInt('CODEYANG_TIMEOUT', 3000);
```

### 2. 布尔值处理
```typescript
// ❌ 错误（'false'字符串也是truthy）
const debug = !!process.env.CODEYANG_DEBUG;

// ✅ 正确
const debug = envBool('CODEYANG_DEBUG', false);
```

### 3. 列表处理
```typescript
// ❌ 错误
const filter = (process.env.CODEYANG_FILTER || '').split(',').filter(Boolean);

// ✅ 正确
const filter = envList('CODEYANG_FILTER');
```

### 4. 密钥处理
```typescript
// ❌ 错误
const apiKey = process.env.CODEYANG_API_KEY || '';

// ✅ 正确
const apiKey = envSecret('CODEYANG_API_KEY', '');
```

### 5. 测试文件例外
测试文件中设置环境变量可以保留：
```typescript
// ✅ 测试中可以这样写
beforeEach(() => {
  process.env.CODEYANG_DEBUG = 'true';
});

afterEach(() => {
  delete process.env.CODEYANG_DEBUG;
});
```

## 收益

1. **类型安全**: 所有环境变量访问都有类型检查
2. **自动验证**: envReader会验证值的合法性（choices、数值范围）
3. **统一默认值**: 默认值在env.ts中集中管理
4. **更好的错误提示**: 访问未声明的变量会立即报错
5. **防止常见bug**: 
   - 布尔值"false"被当作true的问题
   - 数值解析失败返回NaN的问题
   - 空字符串vs undefined的问题

## 下一步

1. 继续重构工具模块（BashTool, WriteTool等）
2. 重构utils模块
3. 运行完整测试套件验证
4. 更新STATUS.md移除"环境变量读取未统一"这一短板

## 测试验证

在每个模块重构后运行：
```bash
npm test
npm run build
npx tsc --noEmit
```

确保没有引入新的错误。
