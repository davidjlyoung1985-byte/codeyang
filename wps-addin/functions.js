/**
 * CodeYang WPS Add-in - Functions
 * 后台命令执行逻辑
 */

Office.onReady(() => {
  console.log('Functions ready');
});

/**
 * 生成内容（从功能区按钮调用）
 */
async function generateContent(event) {
  try {
    // 获取选中的文本
    const selectedText = await getSelectedText();

    if (!selectedText) {
      showNotification('请先选择文本');
      event.completed();
      return;
    }

    // 调用 AI 生成
    showNotification('AI 正在生成内容...');

    const response = await callCodeYangAPI(
      `优化或扩展以下内容：\n${selectedText}`
    );

    // 替换选中的文本
    await replaceSelectedText(response);

    showNotification('✅ 内容已生成');
  } catch (error) {
    showNotification('❌ 生成失败: ' + error.message);
  } finally {
    event.completed();
  }
}

/**
 * 从选中内容生成（右键菜单调用）
 */
async function generateFromSelection(event) {
  try {
    const selectedText = await getSelectedText();

    if (!selectedText) {
      showNotification('请先选择文本');
      event.completed();
      return;
    }

    // 显示选项对话框
    const action = await showActionDialog();

    let prompt = '';
    switch (action) {
      case 'optimize':
        prompt = `优化以下内容：\n${selectedText}`;
        break;
      case 'explain':
        prompt = `解释以下内容：\n${selectedText}`;
        break;
      case 'translate':
        prompt = `将以下内容翻译成英文：\n${selectedText}`;
        break;
      case 'summarize':
        prompt = `总结以下内容：\n${selectedText}`;
        break;
      default:
        event.completed();
        return;
    }

    showNotification('AI 正在处理...');
    const response = await callCodeYangAPI(prompt);

    // 在选中文本后插入
    await insertAfterSelection(response);

    showNotification('✅ 处理完成');
  } catch (error) {
    showNotification('❌ 处理失败: ' + error.message);
  } finally {
    event.completed();
  }
}

/**
 * 获取选中的文本
 */
function getSelectedText() {
  return new Promise((resolve) => {
    Office.context.document.getSelectedDataAsync(
      Office.CoercionType.Text,
      (result) => {
        if (result.status === Office.AsyncResultStatus.Succeeded) {
          resolve(result.value || '');
        } else {
          resolve('');
        }
      }
    );
  });
}

/**
 * 替换选中的文本
 */
function replaceSelectedText(text) {
  return new Promise((resolve, reject) => {
    Office.context.document.setSelectedDataAsync(
      text,
      { coercionType: Office.CoercionType.Text },
      (result) => {
        if (result.status === Office.AsyncResultStatus.Succeeded) {
          resolve();
        } else {
          reject(new Error('替换失败'));
        }
      }
    );
  });
}

/**
 * 在选中文本后插入
 */
function insertAfterSelection(text) {
  return new Promise((resolve, reject) => {
    // 先获取当前选中位置
    Office.context.document.getSelectedDataAsync(
      Office.CoercionType.Text,
      (result) => {
        if (result.status === Office.AsyncResultStatus.Succeeded) {
          // 插入内容
          Office.context.document.setSelectedDataAsync(
            '\n\n--- AI 生成内容 ---\n' + text,
            { coercionType: Office.CoercionType.Text },
            (insertResult) => {
              if (insertResult.status === Office.AsyncResultStatus.Succeeded) {
                resolve();
              } else {
                reject(new Error('插入失败'));
              }
            }
          );
        } else {
          reject(new Error('获取选中位置失败'));
        }
      }
    );
  });
}

/**
 * 显示通知
 */
function showNotification(message) {
  if (Office.context.ui && Office.context.ui.displayDialogAsync) {
    // 使用对话框显示
    console.log(message);
  } else {
    // 降级到控制台
    console.log(message);
  }
}

/**
 * 显示操作选择对话框
 */
function showActionDialog() {
  return new Promise((resolve) => {
    // 简化版本：直接返回默认操作
    // 实际使用中可以用 Office.context.ui.displayDialogAsync 显示对话框
    resolve('optimize');
  });
}

/**
 * 调用 CodeYang API
 */
async function callCodeYangAPI(message) {
  // 读取配置
  const apiKey = Office.context.document.settings.get('codeyangApiKey') || '';
  const apiBaseUrl = Office.context.document.settings.get('codeyangApiUrl') || 'http://localhost:3000';
  const model = Office.context.document.settings.get('codeyangModel') || 'deepseek-chat';

  if (!apiKey) {
    throw new Error('请先配置 API Key');
  }

  const response = await fetch(`${apiBaseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model,
      messages: [
        {
          role: 'system',
          content: '你是 CodeYang AI 助手，简洁专业地完成任务。',
        },
        {
          role: 'user',
          content: message,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`API 请求失败: ${response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// 注册命令
Office.actions.associate('generateContent', generateContent);
Office.actions.associate('generateFromSelection', generateFromSelection);
