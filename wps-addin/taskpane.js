/**
 * CodeYang WPS Add-in - Task Pane Script
 * AI 助手的主要交互逻辑
 */

// 配置
const CONFIG = {
  apiBaseUrl: 'http://localhost:3000', // CodeYang API 地址
  apiKey: '', // 用户 API Key（实际上是 Web API Key）
  model: 'deepseek-chat', // 默认模型
  csrfToken: '', // CSRF Token
};

// 初始化
if (typeof Office !== 'undefined' && Office.onReady) {
  // 在 Office/WPS 环境中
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
} else {
  // 在浏览器环境中
  document.addEventListener('DOMContentLoaded', () => {
    console.log('CodeYang running in browser mode');

    // 绑定回车键发送
    document.getElementById('userInput').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        sendMessage();
      }
    });

    // 显示浏览器模式提示
    addMessage('system', '📢 浏览器模式：AI 生成的内容将复制到剪贴板，请手动粘贴到 WPS');
  });
}

/**
 * 加载用户配置
 */
function loadUserConfig() {
  // 在浏览器环境中，从 localStorage 读取
  if (typeof Office === 'undefined' || !Office.context || !Office.context.document) {
    CONFIG.apiKey = localStorage.getItem('codeyangApiKey') || '';
    CONFIG.apiBaseUrl = localStorage.getItem('codeyangApiUrl') || CONFIG.apiBaseUrl;
    CONFIG.model = localStorage.getItem('codeyangModel') || CONFIG.model;
    return;
  }

  // 从 Office 设置中读取配置
  try {
    Office.context.document.settings.refreshAsync((result) => {
      if (result.status === Office.AsyncResultStatus.Succeeded) {
        CONFIG.apiKey = Office.context.document.settings.get('codeyangApiKey') || '';
        CONFIG.apiBaseUrl = Office.context.document.settings.get('codeyangApiUrl') || CONFIG.apiBaseUrl;
        CONFIG.model = Office.context.document.settings.get('codeyangModel') || CONFIG.model;
      }
    });
  } catch (error) {
    console.log('无法从 Office 设置读取配置');
  }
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
 * 获取 CSRF Token
 */
async function fetchCSRFToken() {
  if (!CONFIG.apiKey) return;

  try {
    const response = await fetch(`${CONFIG.apiBaseUrl}/api/csrf-token`, {
      headers: {
        'Authorization': `Bearer ${CONFIG.apiKey}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      CONFIG.csrfToken = data.token;
      console.log('✅ CSRF Token 已获取');
    }
  } catch (error) {
    console.error('获取 CSRF Token 失败:', error);
  }
}

/**
 * 调用 CodeYang API (SSE 流式响应)
 */
async function callCodeYangAPI(message, context = '') {
  if (!CONFIG.apiKey) {
    throw new Error('请先配置 Web API Key');
  }

  // 确保有 CSRF Token
  if (!CONFIG.csrfToken) {
    await fetchCSRFToken();
  }

  // 如果有上下文，合并到消息中
  const fullMessage = context ? `${message}\n\n文档上下文：\n${context}` : message;

  const response = await fetch(`${CONFIG.apiBaseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${CONFIG.apiKey}`,
      'X-CSRF-Token': CONFIG.csrfToken,
    },
    body: JSON.stringify({
      message: fullMessage,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API 请求失败 (${response.status}): ${errorText}`);
  }

  // 处理 SSE 流式响应
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullResponse = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n');

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));

          if (data.type === 'delta') {
            fullResponse += data.text;
          } else if (data.type === 'error') {
            throw new Error(data.text);
          }
        } catch (e) {
          // 忽略解析错误
        }
      }
    }
  }

  return fullResponse || '无响应';
}

/**
 * 获取当前文档上下文
 */
async function getCurrentDocumentContext() {
  // 在浏览器环境中，Office API 不可用
  if (typeof Office === 'undefined' || !Office.context || !Office.context.document) {
    return '';
  }

  return new Promise((resolve) => {
    try {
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
    } catch (error) {
      console.log('无法获取文档上下文（非 Office/WPS 环境）');
      resolve('');
    }
  });
}

/**
 * 获取选中的文本
 */
async function getSelectedText() {
  // 在浏览器环境中，Office API 不可用
  if (typeof Office === 'undefined' || !Office.context || !Office.context.document) {
    return '';
  }

  return new Promise((resolve) => {
    try {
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
    } catch (error) {
      console.log('无法获取选中文本（非 Office/WPS 环境）');
      resolve('');
    }
  });
}

/**
 * 插入内容到文档
 */
async function insertContentToDocument(content) {
  // 在浏览器环境中，Office API 不可用
  if (typeof Office === 'undefined' || !Office.context || !Office.context.document) {
    // 降级方案：复制到剪贴板
    try {
      await navigator.clipboard.writeText(content);
      addMessage('system', '✅ 内容已复制到剪贴板，请在 WPS 中粘贴（Ctrl+V）');
      return;
    } catch (error) {
      addMessage('system', '⚠️ 请手动复制内容到 WPS');
      return;
    }
  }

  return new Promise((resolve, reject) => {
    try {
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
    } catch (error) {
      reject(error);
    }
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
 * 切换配置显示
 */
function toggleConfig() {
  const configSection = document.getElementById('configSection');
  configSection.classList.toggle('hidden');

  // 加载当前配置
  if (!configSection.classList.contains('hidden')) {
    document.getElementById('apiKeyInput').value = CONFIG.apiKey;
    document.getElementById('modelSelect').value = CONFIG.model;
  }
}

/**
 * 保存配置
 */
function saveConfig() {
  const apiKey = document.getElementById('apiKeyInput').value.trim();
  const model = document.getElementById('modelSelect').value;

  if (!apiKey) {
    alert('请输入 API Key');
    return;
  }

  CONFIG.apiKey = apiKey;
  CONFIG.model = model;

  // 保存到 localStorage
  localStorage.setItem('codeyangApiKey', apiKey);
  localStorage.setItem('codeyangModel', model);

  addMessage('system', '✅ 配置已保存');
  toggleConfig();
}

/**
 * 隐藏错误
 */
function hideError() {
  const errorBox = document.getElementById('errorBox');
  errorBox.classList.remove('active');
}
