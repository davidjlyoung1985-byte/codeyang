# CodeYangAI.dtm 加载到 WPS 的完整教程

## 📋 什么是 .dtm 文件？

- **dtm** = **D**ocument **T**emplate **M**acro
- WPS Office 的 JS 宏加载项格式
- 类似于 Office 的 COM 加载项，但更轻量

---

## 🚀 方法 1：通过加载项管理器（最标准）

### 步骤 1：打开 WPS 文字
双击打开 WPS 文字应用

### 步骤 2：进入加载项管理器

**路径 A**（WPS 2019+）：
1. 点击 **开发工具** 选项卡
2. 点击 **加载项** 或 **加载项管理**

**路径 B**（所有版本）：
1. 点击左上角 **文件**
2. 点击 **选项**
3. 点击左侧的 **加载项** 或 **信任中心**
4. 点击 **加载项管理**

### 步骤 3：添加 dtm 文件

1. 在加载项管理器窗口，点击 **添加** 或 **浏览**
2. 导航到：`C:\Users\Ehua\codeyang\wps-addin\`
3. 选择文件：**CodeYangAI.dtm**
4. 点击 **打开**

### 步骤 4：启用加载项

1. 在加载项列表中找到 **CodeYangAI**
2. 勾选 ☑️ 启用
3. 点击 **确定**

### 步骤 5：使用加载项

**重启 WPS** 后，加载项会自动加载：
- 可能会在功能区出现新按钮
- 或者通过宏运行（Alt+F8）

---

## 🛠️ 方法 2：通过 JS 宏管理器

### 步骤 1：打开 JS 宏管理器

1. 打开 **WPS 文字**
2. 点击 **开发工具** → **JS 宏**

### 步骤 2：导入 JS 宏

1. 点击 **导入** 或 **添加**
2. 选择：`C:\Users\Ehua\codeyang\wps-addin\CodeYangAI.dtm`
   - 或者选择 `CodeYangAI.js`（效果一样）
3. 点击 **打开**

### 步骤 3：运行宏

1. 在 JS 宏列表中选择 **CodeYangAI**
2. 点击 **运行** 或 **执行**

---

## 📂 方法 3：复制到 WPS 加载项目录（自动加载）

### 找到 WPS 加载项目录

**默认路径**（根据你的 WPS 版本可能不同）：

```
C:\Users\Ehua\AppData\Roaming\Kingsoft\WPS Office\AddOns\
```

或者：

```
C:\Users\Ehua\AppData\Roaming\Kingsoft\WPS Office\11.1.0.xxx\office6\addons\
```

### 复制文件

```bash
# 在命令行执行
copy C:\Users\Ehua\codeyang\wps-addin\CodeYangAI.dtm "%APPDATA%\Kingsoft\WPS Office\AddOns\"
```

### 重启 WPS

重启 WPS 后，加载项会自动加载

---

## 🔍 验证加载项是否加载成功

### 方法 1：查看加载项列表

1. 文件 → 选项 → 加载项
2. 查看"可用加载项"或"活动加载项"
3. 应该能看到 **CodeYangAI**

### 方法 2：查看 JS 宏列表

1. 开发工具 → JS 宏
2. 应该能看到 **CodeYangAI** 宏

### 方法 3：直接运行

1. 按 **Alt+F8** 打开宏对话框
2. 应该能看到相关的宏

---

## ⚙️ 配置加载项（如果需要）

### 修改 URL 地址

如果需要更改服务器地址，编辑 `CodeYangAI.dtm` 文件：

```javascript
// 找到这一行
var PANEL_URL = "http://localhost:3000/taskpane.html";

// 修改为你的地址
var PANEL_URL = "http://your-server:port/path";
```

---

## 🎮 使用加载项

### 运行方式 1：通过宏

1. 按 **Alt+F8**
2. 选择 `CodeYangAI` 相关的宏
3. 点击 **运行**

### 运行方式 2：通过功能区（如果有）

加载项可能会在功能区添加按钮，直接点击

### 运行方式 3：通过 JS 宏

1. 开发工具 → JS 宏
2. 选择 CodeYangAI
3. 点击运行

---

## 🎯 预期效果

运行后应该会：
1. **打开浏览器窗口**
2. 访问：http://localhost:3000/taskpane.html
3. 显示 CodeYang AI 助手界面

或者（取决于 WPS 版本）：
1. **在 WPS 内嵌入 Web 视图**
2. 在侧边栏或对话框显示 AI 助手

---

## ❓ 常见问题

### Q1: 找不到"加载项管理"？

**A**: 不同 WPS 版本位置不同：
- 文件 → 选项 → 加载项
- 文件 → 选项 → 信任中心 → 加载项
- 开发工具 → 加载项
- 工具 → 宏 → 安全性 → 可信任位置

### Q2: 添加后不显示？

**A**: 
1. 检查文件扩展名是否为 `.dtm`
2. 重启 WPS
3. 尝试用 JS 宏方式导入

### Q3: 运行后显示错误？

**A**: 
1. 确保服务器正在运行（http://localhost:3000）
2. 在浏览器访问该地址测试
3. 检查防火墙设置

### Q4: WPS 版本太旧不支持？

**A**: 
- 使用 VBA 宏方式（CodeYangAI.bas）
- 或者直接在浏览器使用（http://localhost:3000/taskpane.html）

---

## 🔧 故障排除

### 检查服务器是否运行

```bash
# 在浏览器访问
http://localhost:3000/taskpane.html
```

如果浏览器能打开，说明服务器正常。

### 查看 WPS 日志

WPS 可能会在以下位置记录加载项错误：
```
C:\Users\Ehua\AppData\Local\Kingsoft\WPS Office\logs\
```

---

## 📸 界面示意

### 加载项管理器
```
┌──────────────────────────────┐
│   加载项管理器                │
├──────────────────────────────┤
│ ☑ CodeYangAI                 │
│ ☐ 其他加载项                 │
│                              │
│ [添加] [删除] [设置]         │
│                              │
│        [确定]  [取消]        │
└──────────────────────────────┘
```

---

## 💡 小贴士

### 推荐方式排序

1. **VBA 宏**（CodeYangAI.bas）- 最稳定
2. **JS 宏导入**（CodeYangAI.js）- 较简单
3. **dtm 加载项**（CodeYangAI.dtm）- 较复杂

### 为什么 VBA 更推荐？

- ✅ WPS 对 VBA 支持最成熟
- ✅ 兼容性最好
- ✅ 不需要特殊权限
- ✅ 调试更方便

---

## 🎓 总结

**加载 CodeYangAI.dtm 的 3 种方法**：

1. **加载项管理器** - 标准方式
2. **JS 宏导入** - 简单方式
3. **复制到目录** - 自动方式

**如果遇到困难，建议使用 VBA 宏方式！**

---

**现在就试试吧！** 🚀

**文件路径**：`C:\Users\Ehua\codeyang\wps-addin\CodeYangAI.dtm`
