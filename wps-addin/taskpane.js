/**
 * CodeYang WPS Add-in - Task Pane Script
 * AI 助手的主要交互逻辑
 */

// 配置
const CONFIG = {
  apiBaseUrl: 'http://localhost:3000', // CodeYang API 地址
  apiKey: '', // 用户 API Key
  model: 'deepseek-chat', // 默认模型
};

// 初始化
Office.onReady((info) => {
  console.log('CodeYang WPS Add-in loaded');
  console.log('Host:', info.host);
  console.log('Platform:', info.platform);

  // 加载用户配置
  loadUserConfig();

  // 绑定回车键发送
  document.getElementById('userInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  });
});

/**
 * 加载用户配置
 */
function loadUserConfig() {
  // 从 Office 设置中读取配置
  Office.context.document.settings.refreshAsync((result) => {
    if (result.status === Office.AsyncResultStatus.Succeeded) {
      CONFIG.apiKey = Office.context.document.settings.get('codeyangApiKey') || '';
      CONFIG.apiBaseUrl = Office.context.document.settings.get('codeyangApiUrl') || CONFIG.apiBaseUrl;
      CONFIG.model = Office.context.document.settings.get('codeyangModel') || CONFIG.model;
    }
  });
}

/**
 * 发送消息
 */
async function sendMessage() {
  const input = document.getElementById('userInput');
  const message = input.value.trim();

  if (!message) {
    return;
  }

  // 显示用户消息
  addMessage('user', message);
  input.value = '';

  // 显示加载状态
  showLoading(true);
  hideError();

  try {
    // 获取当前文档内容作为上下文
    const context = await getCurrentDocumentContext();

    // 调用 CodeYang API
    const response = await callCodeYangAPI(message, context);

    // 显示 AI 回复
    addMessage('assistant', response);

    // 询问是否插入到文档
    if (confirm('是否将 AI 生成的内容插入到文档？')) {
      await insertContentToDocument(response);
    }
  } catch (error) {
    console.error('Error:', error);
    showError('发生错误：' + error.message);
  } finally {
    showLoading(false);
  }
}

/**
 * 快捷操作
 */
async function quickAction(action) {
  const input = document.getElementById('userInput');

  try {
    // 获取选中的文本
    const selectedText = await getSelectedText();

    let prompt = '';
    switch (action) {
      case '生成代码':
        prompt = selectedText
          ? `根据以下需求生成代码：\n${selectedText}`
          : '请描述你想生成什么代码';
        break;
      case '优化文档':
        prompt = selectedText
          ? `优化以下文档内容：\n${selectedText}`
          : '请选择要优化的文本';
        break;
      case '总结内容':
        prompt = selectedText
          ? `总结以下内容：\n${selectedText}`
          : '请选择要总结的文本';
        break;
      case '翻译':
        prompt = selectedText
          ? `将以下内容翻译成英文：\n${selectedText}`
          : '请选择要翻译的文本';
        break;
      case '解释':
        prompt = selectedText
          ? `解释以下内容：\n${selectedText}`
          : '请选择要解释的文本';
        break;
    }

    input.value = prompt;
    if (selectedText) {
      await sendMessage();
    }
  } catch (error) {
    console.error('Quick action error:', error);
    input.value = `${action}：`;
  }
}

/**
 * 调用 CodeYang API
 */
async function callCodeYangAPI(message, context = '') {
  if (!CONFIG.apiKey) {
    throw new Error('请先配置 API Key');
  }

  const response = await fetch(`${CONFIG.apiBaseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${CONFIG.apiKey}`,
    },
    body: JSON.stringify({
      model: CONFIG.model,
      messages: [
        {
          role: 'system',
          content: '你是 CodeYang AI 助手，帮助用户在 WPS Office 中完成各种任务。',
        },
        ...(context ? [{
          role: 'system',
          content: `当前文档上下文：\n${context}`,
        }] : []),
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

/**
 * 获取当前文档上下文
 */
async function getCurrentDocumentContext() {
  return new Promise((resolve) => {
    if (Office.context.document.getFilePropertiesAsync) {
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
    } else {
      resolve('');
    }
  });
}

/**
 * 获取选中的文本
 */
async function getSelectedText() {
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
 * 插入内容到文档
 */
async function insertContentToDocument(content) {
  return new Promise((resolve, reject) => {
    Office.context.document.setSelectedDataAsync(
      content,
      { coercionType: Office.CoercionType.Text },
      (result) => {
        if (result.status === Office.AsyncResultStatus.Succeeded) {
          addMessage('system', '✅ 内容已插入到文档');
          resolve();
        } else {
          reject(new Error('插入失败'));
        }
      }
    );
  });
}

/**
 * 添加消息到聊天框
 */
function addMessage(type, content) {
  const chatBox = document.getElementById('chatBox');
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${type}`;
  messageDiv.textContent = content;
  chatBox.appendChild(messageDiv);
  chatBox.scrollTop = chatBox.scrollHeight;
}

/**
 * 显示/隐藏加载状态
 */
function showLoading(show) {
  const loading = document.getElementById('loading');
  if (show) {
    loading.classList.add('active');
  } else {
    loading.classList.remove('active');
  }
}

/**
 * 显示错误
 */
function showError(message) {
  const errorBox = document.getElementById('errorBox');
  errorBox.textContent = message;
  errorBox.classList.add('active');
}

/**
 * 隐藏错误
 */
function hideError() {
  const errorBox = document.getElementById('errorBox');
  errorBox.classList.remove('active');
}
