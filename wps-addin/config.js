/**
 * CodeYang WPS Add-in - Configuration Script
 */

Office.onReady(() => {
  console.log('Config page loaded');
  loadConfig();
});

/**
 * 加载现有配置
 */
function loadConfig() {
  Office.context.document.settings.refreshAsync((result) => {
    if (result.status === Office.AsyncResultStatus.Succeeded) {
      const apiKey = Office.context.document.settings.get('codeyangApiKey') || '';
      const apiUrl = Office.context.document.settings.get('codeyangApiUrl') || 'http://localhost:3000';
      const model = Office.context.document.settings.get('codeyangModel') || 'deepseek-chat';

      document.getElementById('apiKey').value = apiKey;
      document.getElementById('apiUrl').value = apiUrl;
      document.getElementById('model').value = model;
    }
  });
}

/**
 * 保存配置
 */
function saveConfig() {
  const apiKey = document.getElementById('apiKey').value.trim();
  const apiUrl = document.getElementById('apiUrl').value.trim();
  const model = document.getElementById('model').value;

  if (!apiKey) {
    alert('请输入 API Key');
    return;
  }

  // 保存到 Office 设置
  Office.context.document.settings.set('codeyangApiKey', apiKey);
  Office.context.document.settings.set('codeyangApiUrl', apiUrl);
  Office.context.document.settings.set('codeyangModel', model);

  Office.context.document.settings.saveAsync((result) => {
    if (result.status === Office.AsyncResultStatus.Succeeded) {
      showSuccess();
    } else {
      alert('保存失败，请重试');
    }
  });
}

/**
 * 显示成功消息
 */
function showSuccess() {
  const successMsg = document.getElementById('successMsg');
  successMsg.classList.add('active');
  setTimeout(() => {
    successMsg.classList.remove('active');
  }, 3000);
}
