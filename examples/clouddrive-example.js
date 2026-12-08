#!/usr/bin/env node

/**
 * CodeYang 网盘工具使用示例
 *
 * 运行方式：
 * node examples/clouddrive-example.js
 */

import { Agent, tools } from '../dist/lib.js';

async function main() {
  console.log('='.repeat(60));
  console.log('CodeYang 网盘工具示例');
  console.log('='.repeat(60));
  console.log();

  // 1. 列出所有网盘相关工具
  const cloudTools = tools.filter(t => t.name.includes('Cloud'));
  console.log('可用的网盘工具:');
  cloudTools.forEach(tool => {
    console.log(`  - ${tool.name}: ${tool.description}`);
  });
  console.log();

  // 2. 获取网盘信息
  console.log('示例 1: 获取网盘信息');
  console.log('-'.repeat(60));
  const infoTool = tools.find(t => t.name === 'GetCloudDriveInfo');
  if (infoTool) {
    const result = await infoTool.execute({
      shareUrl: 'https://pan.baidu.com/s/1abc123'
    });
    console.log(result);
  }
  console.log();

  // 3. 解析百度网盘链接
  console.log('示例 2: 解析百度网盘分享链接');
  console.log('-'.repeat(60));
  const parseTool = tools.find(t => t.name === 'ParseCloudDriveShare');
  if (parseTool) {
    const result = await parseTool.execute({
      shareUrl: 'https://pan.baidu.com/s/1abc123',
      password: 'xyz1'
    });
    console.log(result);
  }
  console.log();

  // 4. 解析阿里云盘链接
  console.log('示例 3: 解析阿里云盘分享链接');
  console.log('-'.repeat(60));
  if (parseTool) {
    const result = await parseTool.execute({
      shareUrl: 'https://www.aliyundrive.com/s/abc123def'
    });
    console.log(result);
  }
  console.log();

  // 5. 识别不同网盘类型
  console.log('示例 4: 识别不同网盘类型');
  console.log('-'.repeat(60));
  const testUrls = [
    'https://pan.baidu.com/s/test',
    'https://www.aliyundrive.com/s/test',
    'https://cloud.189.cn/web/share?code=test',
    'https://pan.xunlei.com/s/test',
    'https://pan.quark.cn/s/test',
    'https://www.123pan.com/s/test',
    'https://yun.139.com/w/test',
  ];

  for (const url of testUrls) {
    const result = await infoTool.execute({ shareUrl: url });
    const parsed = JSON.parse(result);
    console.log(`  ${url}`);
    console.log(`    → 网盘类型: ${parsed.driveType}`);
  }
  console.log();

  // 使用说明
  console.log('='.repeat(60));
  console.log('使用说明:');
  console.log('='.repeat(60));
  console.log('1. 网盘直链获取需要登录态，建议使用 LinkSwift 浏览器插件');
  console.log('2. LinkSwift 项目: https://github.com/hmjz100/LinkSwift');
  console.log('3. 获取直链后，使用 DownloadFromCloudDrive 工具下载文件');
  console.log('4. 详细文档: docs/CLOUDDRIVE_TOOLS.md');
  console.log('='.repeat(60));
}

main().catch(console.error);
