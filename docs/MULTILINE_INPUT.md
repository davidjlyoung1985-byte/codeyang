# 多行输入功能说明

## 功能描述

CodeYang 现在支持多行输入，可以更方便地输入长提示词和复杂指令。

## 使用方法

### 反斜杠续行

在行尾输入 `\`（反斜杠）即可继续输入下一行：

```bash
-> Create a function that \
.. validates email addresses and \
.. returns true if valid, \
.. false otherwise
```

**效果**：三行会被合并成一个完整的输入发送给 AI。

### 实际示例

```bash
# 单行输入（原有方式，仍然支持）
-> List all TypeScript files

# 多行输入（新功能）
-> Write a function that: \
.. - Accepts a user object \
.. - Validates all required fields \
.. - Returns error messages for invalid fields \
.. - Uses TypeScript strict types
```

## 技术细节

- 行尾的 `\` 会被移除，行与行之间用换行符 `\n` 连接
- 多行模式下的提示符变为 `.. `（灰色）
- 按 Ctrl+D 或关闭会自动清除未完成的多行输入
- 空行在多行模式下会保留（如果需要空行分隔）

## 适用场景

✅ **长提示词**：编写详细的需求描述  
✅ **复杂指令**：分步骤说明任务  
✅ **代码片段**：粘贴多行代码进行讨论  
✅ **结构化输入**：使用列表、段落等格式

## 向后兼容

此功能完全向后兼容，原有的单行输入方式仍然可用：
- 不使用 `\` 结尾就是单行输入
- 按 Enter 立即提交（原有行为）

---

**实现版本**: v2.0.2+  
**测试覆盖**: 6 个测试用例全部通过
