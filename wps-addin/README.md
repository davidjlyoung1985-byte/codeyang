# CodeYang WPS 加载项

🤖 在 WPS Office 中使用 CodeYang AI 助手

---

## 📖 功能特点

- ✅ **AI 对话**：在 WPS 中直接与 CodeYang AI 对话
- ✅ **代码生成**：生成和优化代码片段
- ✅ **文档写作**：AI 辅助写作、总结、翻译
- ✅ **智能分析**：分析文档内容，提供建议
- ✅ **快捷操作**：一键优化、总结、翻译
- ✅ **上下文感知**：自动获取当前文档内容作为上下文

---

## 🚀 安装步骤

### 方法 1：本地开发安装

#### 1. 准备环境
```bash
# 确保已安装 Node.js
node --version

# 确保 CodeYang 项目已构建
cd codeyang
npm run build
```

#### 2. 启动本地服务器
```bash
# 在 wps-addin 目录下启动服务
cd wps-addin
npx http-server -p 3000 --cors
```

#### 3. 在 WPS 中安装

**WPS 文字**：
1. 打开 WPS 文字
2. 点击 **开发工具** → **加载项**
3. 点击 **添加加载项**
4. 选择 `manifest.xml` 文件
5. 点击 **确定**

**如果没有"开发工具"选项卡**：
1. 文件 → 选项 → 自定义功能区
2. 勾选 **开发工具**

#### 4. 配置 API Key
1. 点击功能区的 **CodeYang AI** → **打开助手**
2. 在侧边栏中点击 **配置**
3. 输入你的 API Key（从 https://platform.deepseek.com 获取）
4. 保存配置

---

### 方法 2：生产环境部署

#### 1. 部署到服务器
```bash
# 将 wps-addin 目录上传到你的服务器
# 确保可以通过 HTTPS 访问

# 例如：
https://your-domain.com/wps-addin/
```

#### 2. 修改 manifest.xml
```xml
<!-- 将所有 localhost:3000 替换为你的服务器地址 -->
<SourceLocation DefaultValue="https://your-domain.com/wps-addin/taskpane.html" />
```

#### 3. 分发给用户
- 将 `manifest.xml` 分发给用户
- 用户按照方法 1 的步骤 3 安装

---

## 📚 使用指南

### 基本使用

#### 1. 打开助手
- 点击功能区的 **CodeYang AI** → **打开助手**
- 或按快捷键 **Ctrl+Shift+Y**

#### 2. 对话交互
- 在输入框中输入问题
- 点击 **发送** 或按 **Enter**
- AI 回复会显示在聊天框中

#### 3. 插入到文档
- AI 生成内容后，会询问是否插入到文档
- 点击 **确定** 即可插入到光标位置

### 快捷操作

#### 📝 生成代码
1. 在输入框中描述需求
2. 点击 **生成代码** 按钮
3. AI 会生成相应的代码

#### ✨ 优化文档
1. 选中要优化的文本
2. 点击 **优化文档** 按钮
3. AI 会优化并返回结果

#### 📄 总结内容
1. 选中要总结的文本
2. 点击 **总结内容** 按钮
3. AI 会生成摘要

#### 🌐 翻译
1. 选中要翻译的文本
2. 点击 **翻译** 按钮
3. AI 会翻译成英文（可在代码中修改目标语言）

#### 💡 解释
1. 选中要解释的内容
2. 点击 **解释** 按钮
3. AI 会详细解释

---

## 🔧 配置选项

### API 配置

| 配置项 | 说明 | 示例 |
|-------|------|------|
| **API Key** | LLM 提供商的 API Key | sk-xxx... |
| **API 地址** | CodeYang API 服务地址 | http://localhost:3000 |
| **模型** | 使用的 AI 模型 | deepseek-chat |

### 支持的模型

- **DeepSeek Chat**（推荐）- 通用对话，性价比高
- **DeepSeek Coder** - 专注代码生成和优化
- **GPT-4** - OpenAI 最强模型
- **GPT-3.5 Turbo** - 快速响应
- **Claude 3 Sonnet** - Anthropic 模型

---

## 🛠️ 开发说明

### 项目结构
```
wps-addin/
├── manifest.xml          # 加载项配置文件
├── taskpane.html         # 任务窗格 UI
├── taskpane.js           # 任务窗格逻辑
├── config.html           # 配置页面
├── config.js             # 配置逻辑
├── functions.html        # 命令函数页面
├── functions.js          # 命令函数逻辑
└── README.md            # 说明文档
```

### 自定义开发

#### 添加新的快捷操作
编辑 `taskpane.js`，在 `quickAction` 函数中添加新的 case：

```javascript
case '你的操作':
  prompt = selectedText
    ? `对以下内容执行操作：\n${selectedText}`
    : '请选择文本';
  break;
```

然后在 `taskpane.html` 中添加按钮：
```html
<button class="quick-btn" onclick="quickAction('你的操作')">🎯 你的操作</button>
```

#### 修改 AI 提示词
编辑 `taskpane.js` 中的 `callCodeYangAPI` 函数：

```javascript
{
  role: 'system',
  content: '你是 CodeYang AI 助手，你的角色是...',
}
```

---

## ❓ 常见问题

### Q: 加载项无法加载？
**A**: 检查以下几点：
1. 确保本地服务器正在运行（http://localhost:3000）
2. 检查 `manifest.xml` 中的 URL 是否正确
3. 检查 WPS 是否启用了开发工具

### Q: API 调用失败？
**A**: 检查：
1. API Key 是否正确
2. CodeYang 服务是否正在运行
3. 网络连接是否正常
4. 查看浏览器控制台（F12）的错误信息

### Q: 如何调试？
**A**: 
1. 在 WPS 中按 **F12** 打开开发者工具
2. 查看 Console 标签的日志和错误
3. 在 `taskpane.js` 中添加 `console.log()` 调试

### Q: 支持哪些 WPS 版本？
**A**: 
- WPS Office 2019 及以上版本
- WPS Office 专业版
- WPS Office 教育版

---

## 🔐 安全说明

### 数据隐私
- API Key 存储在本地文档设置中
- 不会上传到任何第三方服务器
- 文档内容仅在用户明确操作时发送到 AI

### 推荐做法
- 不要在公共电脑上保存 API Key
- 定期更换 API Key
- 使用 HTTPS 部署生产环境

---

## 📞 支持

- **GitHub Issues**: https://github.com/davidjlyoung1985-byte/codeyang/issues
- **文档**: https://github.com/davidjlyoung1985-byte/codeyang/tree/master/wps-addin

---

## 📄 许可证

MIT + NO CLAUDE License (MITNC-1.0) - 详见 [LICENSE](../LICENSE)

---

**🎉 享受使用 CodeYang WPS 加载项！**
