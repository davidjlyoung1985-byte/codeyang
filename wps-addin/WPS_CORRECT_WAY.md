# ✅ 正确加载到 WPS 的方法

## ⚠️ 重要说明

你说得对！**WPS 加载项格式和 Office 不同**：
- ❌ WPS **不支持** Office.js 的 manifest.xml 格式
- ✅ WPS **支持** .dtm (JS宏) 和 .dtms (加密JS宏) 格式
- ✅ WPS **支持** VBA 宏 (.bas 格式)

之前我创建的 Office Add-in (manifest.xml) 是用于 **Microsoft Office** 的，不适用于 WPS。

---

## 🎯 WPS 的正确加载方法

CodeYang 项目中已经有 WPS 兼容的文件：
- `CodeYangAI.bas` - VBA 宏（推荐）
- `CodeYangAI.js` - JS 宏

---

## 方法 1：使用 VBA 宏（最简单）

### 步骤 1：打开 VBA 编辑器

1. 打开 **WPS 文字**
2. 按 **Alt+F11** 打开 VBA 编辑器
3. 或点击 **开发工具** → **Visual Basic**

### 步骤 2：导入宏文件

1. 在 VBA 编辑器中，点击 **文件** → **导入文件**
2. 选择：`C:\Users\Ehua\codeyang\wps-addin\CodeYangAI.bas`
3. 点击 **打开**

### 步骤 3：运行宏

1. 在 WPS 中按 **Alt+F8**
2. 选择 `CodeYang_OpenPanel` 宏
3. 点击 **运行**

---

## 方法 2：使用 JS 宏

### 步骤 1：启用 JS 宏

1. 打开 **WPS 文字**
2. 点击 **开发工具** → **JS 宏**
3. 点击 **导入**

### 步骤 2：导入 JS 文件

1. 选择：`C:\Users\Ehua\codeyang\wps-addin\CodeYangAI.js`
2. 点击 **打开**

### 步骤 3：运行 JS 宏

1. 在 **JS 宏** 管理器中
2. 选择 `CodeYangAI` 宏
3. 点击 **运行**

---

## 方法 3：创建真正的 WPS 加载项（高级）

如果你想创建 .dtm 格式的 WPS 加载项：

### 创建 dtm 文件

实际上 .dtm 就是 JS 文件的另一个扩展名：

```bash
# 复制 JS 文件为 dtm 格式
cp CodeYangAI.js CodeYangAI.dtm
```

### 安装 dtm 加载项

1. 打开 **WPS 文字**
2. 点击 **开发工具** → **加载项管理**
3. 点击 **添加**
4. 选择 `CodeYangAI.dtm`
5. 勾选启用

---

## 🔧 现在需要做的事

### 1. 更新现有文件

让我更新 `CodeYangAI.bas` 和 `CodeYangAI.js`，让它们连接到正确的服务器地址：

**当前问题**：
- 文件中硬编码了 `http://localhost:3456/wps`
- 但我们的服务器运行在 `http://localhost:3000`

**需要修改**：
```javascript
// 旧的
var PANEL_URL = "http://localhost:3456/wps";

// 改为
var PANEL_URL = "http://localhost:3000/taskpane.html";
```

### 2. 创建 dtm 加载项

我来为你创建一个真正的 WPS .dtm 加载项文件。

---

## 📝 总结

**Office Add-in (manifest.xml)** ≠ **WPS 加载项 (.dtm/.bas)**

- Microsoft Office：使用 manifest.xml + Office.js
- WPS Office：使用 .dtm (JS宏) 或 .bas (VBA宏)

**下一步**：
1. 我更新 CodeYangAI.bas 和 CodeYangAI.js 文件
2. 创建 CodeYangAI.dtm 文件
3. 你按照上面的方法导入到 WPS

---

**要我现在更新这些文件吗？** 😊
