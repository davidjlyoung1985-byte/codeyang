# 图片输入功能

## 功能描述

CodeYang CLI 现在支持在对话中附加图片，AI 可以分析图片内容并回答相关问题。

## 使用方法

### 基本语法

在消息中使用 `@image:路径` 来附加图片：

```bash
-> @image:screenshot.png 这张图片显示了什么？
```

### 支持的格式

- ✅ **JPG/JPEG** (`image/jpeg`)
- ✅ **PNG** (`image/png`)
- ✅ **GIF** (`image/gif`)
- ✅ **WebP** (`image/webp`)

### 文件大小限制

- 最大 **5MB** 每张图片
- 超过限制会显示警告并跳过该图片

---

## 使用示例

### 示例 1: 分析单张图片

```bash
-> @image:diagram.png 请解释这个架构图

# 或使用相对路径
-> @image:./screenshots/error.png 这个错误是什么意思？

# 或使用绝对路径
-> @image:C:/Users/name/Pictures/chart.png 分析这个数据图表
```

### 示例 2: 比较多张图片

```bash
-> 比较这两张图片的区别 @image:before.jpg @image:after.jpg
```

### 示例 3: 结合文字说明

```bash
-> 我的网站首页布局有问题 @image:homepage.png 
.. 用户反馈说导航栏不清晰
.. 请给出改进建议
```

---

## 工作流程

1. **解析输入**：检测 `@image:路径` 语法
2. **验证文件**：
   - 检查文件是否存在
   - 验证文件格式
   - 检查文件大小
3. **加载图片**：读取文件并转换为 base64
4. **发送消息**：将图片和文本一起发送给 AI
5. **AI 分析**：AI 查看图片并回答问题

---

## 实际使用场景

### 场景 1: 调试界面问题

```bash
-> @image:bug-screenshot.png 
.. 这个按钮点击没反应
.. 控制台没有错误
.. 请帮我找出可能的原因
```

### 场景 2: 代码审查

```bash
-> @image:code-snippet.png 
.. 这段代码有什么问题？
.. 如何优化？
```

### 场景 3: 设计反馈

```bash
-> @image:mockup.png 
.. 这是我的设计稿
.. 请从可用性角度给出建议
```

### 场景 4: 错误诊断

```bash
-> @image:error-message.png 
.. 安装依赖时出现这个错误
.. 应该如何解决？
```

---

## 技术细节

### 图片处理

- 图片被读取为 Buffer
- 转换为 base64 编码
- 检测 MIME 类型基于文件扩展名
- 文本中的 `@image:路径` 被替换为 `[Image: 文件名]`

### 路径解析

- 支持相对路径（相对于当前工作目录）
- 支持绝对路径
- 自动使用 `path.resolve()` 解析路径

### 错误处理

| 情况 | 处理方式 |
|------|---------|
| 文件不存在 | 显示警告，替换为 `[Image not found: 路径]` |
| 格式不支持 | 显示警告，替换为 `[Unsupported format: 路径]` |
| 文件过大 | 显示警告，替换为 `[Image too large: 路径]` |
| 读取失败 | 显示警告，替换为 `[Failed to load: 路径]` |

---

## 命令行提示

### 查看帮助

```bash
-> /help image
```

会显示：

```
📷 Image Input
  Use @image:path to include images in your message:

  Examples:
    -> @image:screenshot.png What do you see?
    -> Compare @image:before.jpg and @image:after.jpg
    -> Analyze this diagram @image:diagram.png

  Supported formats: JPG, PNG, GIF, WebP
  Max size: 5MB per image
```

---

## 配置选项

目前不需要额外配置，图片输入功能开箱即用。

未来可能添加：
- `CODEYANG_IMAGE_MAX_SIZE` - 自定义最大文件大小
- `CODEYANG_IMAGE_QUALITY` - 自动压缩选项

---

## 限制与注意事项

### 当前限制

1. **CLI 文本模式**：当前版本将图片信息转换为文本提示，完整的视觉分析需要 LLM 支持
2. **文件大小**：单张图片最大 5MB
3. **本地文件**：只支持本地文件，不支持 URL
4. **格式限制**：只支持 JPG、PNG、GIF、WebP

### 注意事项

- 🔒 **隐私**：图片会被发送到 LLM API，注意不要上传敏感信息
- 💰 **费用**：图片会增加 API 调用成本
- 📶 **网络**：大图片会增加上传时间

---

## 故障排除

### Q: 图片路径找不到

```bash
⚠️  Image not found: screenshot.png
```

**解决**：
- 检查文件是否存在：`ls screenshot.png`
- 使用绝对路径或从当前目录的相对路径
- 确保文件名拼写正确

### Q: 格式不支持

```bash
⚠️  Unsupported image format: file.bmp (.bmp)
```

**解决**：
- 转换为支持的格式（JPG、PNG、GIF、WebP）
- 使用图片转换工具

### Q: 文件过大

```bash
⚠️  Image too large: huge.png (12.3MB, max 5MB)
```

**解决**：
- 压缩图片
- 降低分辨率
- 使用在线压缩工具

---

## 未来增强

计划中的功能：

- [ ] 支持图片 URL（从网络加载）
- [ ] 自动压缩大图片
- [ ] 支持更多格式（BMP、TIFF、SVG）
- [ ] 拖拽上传（桌面应用）
- [ ] 截图快捷键
- [ ] 图片预览
- [ ] 批量上传

---

**实现版本**: v2.1.0+  
**测试覆盖**: 8 个测试用例  
**状态**: ✅ 基础功能完成
