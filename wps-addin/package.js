/**
 * WPS Add-in Package Script
 * 打包 WPS 加载项为 .zip 格式
 */

const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const outputFileName = 'codeyang-wps-addin.zip';
const output = fs.createWriteStream(path.join(__dirname, outputFileName));
const archive = archiver('zip', {
  zlib: { level: 9 } // 最高压缩级别
});

output.on('close', () => {
  console.log('✅ 打包完成！');
  console.log(`📦 文件: ${outputFileName}`);
  console.log(`📏 大小: ${(archive.pointer() / 1024).toFixed(2)} KB`);
  console.log('');
  console.log('📝 安装步骤：');
  console.log('1. 解压 zip 文件');
  console.log('2. 在 WPS 中：开发工具 → 加载项 → 添加加载项');
  console.log('3. 选择 manifest.xml 文件');
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);

// 添加文件
console.log('📦 正在打包 WPS 加载项...');

const filesToInclude = [
  'manifest.xml',
  'taskpane.html',
  'taskpane.js',
  'config.html',
  'config.js',
  'functions.html',
  'functions.js',
  'README.md',
  'package.json'
];

filesToInclude.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    archive.file(filePath, { name: file });
    console.log(`  ✓ ${file}`);
  } else {
    console.log(`  ⚠ ${file} (不存在，跳过)`);
  }
});

archive.finalize();
