# 网盘下载工具 (CloudDrive Tools)

## 概述

CodeYang 现已集成网盘直链下载工具，支持百度网盘、阿里云盘、天翼云盘、迅雷云盘、夸克网盘、123云盘、中国移动云盘等主流网盘平台。

## 支持的网盘

| 网盘 | 识别域名 | 状态 |
|------|---------|------|
| 百度网盘 | pan.baidu.com / yun.baidu.com | ✅ 支持 |
| 阿里云盘 | aliyundrive.com / alipan.com | ✅ 支持 |
| 天翼云盘 | cloud.189.cn | ✅ 支持 |
| 迅雷云盘 | pan.xunlei.com | ✅ 支持 |
| 夸克网盘 | pan.quark.cn | ✅ 支持 |
| 123云盘 | 123pan.com / 123pan.cn | ✅ 支持 |
| 中国移动云盘 | yun.139.com / caiyun.139.com | ✅ 支持 |

## 可用工具

### 1. GetCloudDriveInfo

获取网盘工具信息和支持的网盘类型。

**参数：**
- `shareUrl` (必需): 网盘分享链接

**示例：**
```javascript
{
  "tool": "GetCloudDriveInfo",
  "parameters": {
    "shareUrl": "https://pan.baidu.com/s/1abc123"
  }
}
```

### 2. ParseCloudDriveShare

解析网盘分享链接，识别网盘类型和提取分享 ID。

**参数：**
- `shareUrl` (必需): 网盘分享链接
- `password` (可选): 提取码/分享密码

**示例：**
```javascript
{
  "tool": "ParseCloudDriveShare",
  "parameters": {
    "shareUrl": "https://pan.baidu.com/s/1abc123",
    "password": "xyz1"
  }
}
```

**注意：** 实际获取直链需要登录态（Cookie），建议配合 LinkSwift 浏览器插件使用。

### 3. DownloadFromCloudDrive

使用直链下载网盘文件到本地。

**参数：**
- `directUrl` (必需): 网盘文件的直链地址
- `destPath` (必需): 本地保存路径
- `headers` (可选): 自定义请求头（用于认证或防盗链）

**示例：**
```javascript
{
  "tool": "DownloadFromCloudDrive",
  "parameters": {
    "directUrl": "https://example.com/file/direct-link",
    "destPath": "./downloads/file.zip",
    "headers": {
      "User-Agent": "Mozilla/5.0",
      "Referer": "https://pan.baidu.com"
    }
  }
}
```

## 使用流程

### 推荐工作流

1. **安装 LinkSwift 浏览器插件**
   - GitHub: [hmjz100/LinkSwift](https://github.com/hmjz100/LinkSwift)
   - 支持 Chrome、Edge、Firefox 等浏览器

2. **获取网盘直链**
   - 在浏览器中打开网盘分享链接
   - 使用 LinkSwift 插件获取文件的直链地址

3. **使用 CodeYang 下载**
   ```bash
   # 启动 CodeYang
   node dist/index.js
   
   # 在对话中使用
   User: 使用这个直链下载文件到 ./downloads/file.zip：
         https://example.com/direct-link
   ```

### 命令行方式

```bash
# 查看网盘工具信息
node dist/index.js
> 请调用 GetCloudDriveInfo 工具查看支持的网盘

# 解析网盘分享链接
> 解析这个百度网盘链接: https://pan.baidu.com/s/1abc123 提取码: xyz1

# 下载文件（需要先获取直链）
> 从这个直链下载文件: https://... 保存到 ./file.zip
```

## 技术说明

### 为什么需要 LinkSwift？

网盘直链获取通常需要：
1. **登录态 (Cookie)**: 大多数网盘需要用户登录才能下载
2. **API 鉴权**: 需要调用网盘的私有 API
3. **动态令牌**: 直链地址通常有时效性

LinkSwift 是一个成熟的浏览器插件，已经实现了这些复杂的逻辑。CodeYang 的网盘工具专注于：
- 识别网盘类型
- 验证分享链接格式
- 使用已获取的直链下载文件

### 自定义请求头

某些网盘的直链有防盗链保护，需要设置特定的请求头：

```javascript
{
  "headers": {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    "Referer": "https://pan.baidu.com",
    "Cookie": "BDUSS=...; STOKEN=..."  // 仅在必要时使用
  }
}
```

**安全提醒：** 请勿在公共场合分享包含 Cookie 的配置。

## 常见问题

### Q: 为什么解析返回"需要登录态"？

A: 网盘直链获取需要用户的登录 Cookie。建议：
1. 使用 LinkSwift 浏览器插件在网页上直接获取直链
2. 然后使用 CodeYang 的 `DownloadFromCloudDrive` 工具下载

### Q: 直链下载失败怎么办？

A: 可能的原因：
1. **直链过期**: 网盘直链通常有时效性（几分钟到几小时）
2. **缺少请求头**: 某些网盘需要特定的 `User-Agent` 或 `Referer`
3. **防盗链保护**: 需要设置 `headers` 参数

### Q: 支持批量下载吗？

A: 目前需要逐个文件下载。可以在 CodeYang 对话中请求批量操作：

```
User: 下载以下文件到 ./downloads/ 目录：
      1. https://direct-link-1.com
      2. https://direct-link-2.com
      3. https://direct-link-3.com
```

### Q: 可以不用 LinkSwift 吗？

A: 可以，但需要自己实现网盘 API 调用逻辑。LinkSwift 已经支持了 9 个主流网盘，且持续维护更新。

## 开发说明

### 文件结构

```
src/tools/
├── CloudDriveTool.ts              # 核心实现
├── CloudDriveTool.test.ts         # 单元测试
└── definitions/
    ├── clouddrive.def.ts          # 工具定义
    └── index.ts                   # 注册到工具系统
```

### 添加新网盘支持

1. 在 `CloudDriveTool.ts` 的 `detectCloudDriveType()` 中添加域名识别
2. 实现对应的解析函数（如 `parseXXXShare()`）
3. 在 `executeParseCloudDriveShare()` 中添加 case 分支
4. 添加测试用例到 `CloudDriveTool.test.ts`

### 测试

```bash
# 运行网盘工具测试
npm test -- src/tools/CloudDriveTool.test.ts

# 运行所有测试
npm test
```

## 许可证

本工具集成遵循 CodeYang 的 MIT + NO CLAUDE License (MITNC-1.0)，详见 [LICENSE](../LICENSE)。

LinkSwift 项目独立维护，遵循其自身的许可证条款。

## 相关链接

- [LinkSwift GitHub](https://github.com/hmjz100/LinkSwift)
- [CodeYang 项目](https://github.com/davidjlyoung1985-byte/codeyang)
- [网盘工具 API 参考](./api-reference.md)

## 更新日志

### 2024-12-01
- ✨ 新增网盘直链下载工具
- ✅ 支持 7 大主流网盘平台
- ✅ 通过 15 个单元测试
- 📝 添加完整文档和使用示例
