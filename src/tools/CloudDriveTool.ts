import axios, { AxiosRequestConfig } from 'axios';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { createWriteStream } from 'node:fs';
import { resolveSafePath } from './shared.js';

/**
 * CloudDriveTool - 网盘直链获取和下载工具
 * 支持百度网盘、阿里云盘、天翼云盘等主流网盘
 */

/**
 * 网盘分享解析结果。
 *
 * 目前两类解析（百度/阿里）都只做链接结构识别，返回 success:false +
 * 说明文案——真正的直链必须带登录态，这一点不应被类型藏起来。
 * 用具名类型而不是 `any`，是为了让下一个人看到 success 之外的字段
 * 究竟有哪些，而不是靠猜。
 */
interface CloudDriveShareParseResult {
  success: boolean;
  message: string;
  shareId: string;
  tips: string;
}

/**
 * 百度网盘分享链接解析
 */
async function parseBaiduPanShare(shareUrl: string, _password?: string): Promise<CloudDriveShareParseResult> {
  try {
    // 提取 share_id 和 uk
    const match = shareUrl.match(/\/s\/([A-Za-z0-9_-]+)/);
    if (!match) {
      throw new Error('无效的百度网盘分享链接');
    }
    const shareId = match[1];

    // 注意：实际获取直链需要百度网盘 Cookie 和完整的 API 调用
    // 这里提供基础框架，实际使用需要用户提供 Cookie
    return {
      success: false,
      message: '百度网盘直链获取需要登录态，请使用浏览器插件或提供 Cookie',
      shareId,
      tips: '建议安装 LinkSwift 浏览器插件获取直链',
    };
  } catch (error) {
    throw new Error(`百度网盘解析失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * 阿里云盘分享链接解析
 */
async function parseAliyunDriveShare(shareUrl: string, _password?: string): Promise<CloudDriveShareParseResult> {
  try {
    // 提取 share_id
    const match = shareUrl.match(/\/s\/([A-Za-z0-9]+)/);
    if (!match) {
      throw new Error('无效的阿里云盘分享链接');
    }
    const shareId = match[1];

    return {
      success: false,
      message: '阿里云盘直链获取需要登录态',
      shareId,
      tips: '建议使用阿里云盘官方客户端或 aliyunpan 命令行工具',
    };
  } catch (error) {
    throw new Error(`阿里云盘解析失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * 通用网盘直链下载
 */
async function downloadFromDirectLink(
  directUrl: string,
  destPath: string,
  headers?: Record<string, string>,
): Promise<string> {
  try {
    const safePath = await resolveSafePath(destPath);
    const dir = path.dirname(safePath);
    await fs.mkdir(dir, { recursive: true });

    const config: AxiosRequestConfig = {
      method: 'GET',
      url: directUrl,
      responseType: 'stream',
      timeout: 300000, // 5 分钟超时
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...headers,
      },
    };

    const response = await axios(config);
    const writer = createWriteStream(safePath);

    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve(`文件已下载到: ${safePath}`));
      writer.on('error', reject);
    });
  } catch (error) {
    throw new Error(`下载失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * 检测分享链接类型
 */
function detectCloudDriveType(url: string): string {
  if (url.includes('pan.baidu.com') || url.includes('yun.baidu.com')) {
    return 'baidu';
  }
  if (url.includes('aliyundrive.com') || url.includes('alipan.com')) {
    return 'aliyun';
  }
  if (url.includes('cloud.189.cn')) {
    return 'tianyi';
  }
  if (url.includes('pan.xunlei.com')) {
    return 'xunlei';
  }
  if (url.includes('pan.quark.cn')) {
    return 'quark';
  }
  if (url.includes('123pan.com') || url.includes('123pan.cn')) {
    return '123pan';
  }
  if (url.includes('yun.139.com') || url.includes('caiyun.139.com')) {
    return 'caiyun';
  }
  return 'unknown';
}

// ── Exports ──────────────────────────────────────────────────────

export async function executeParseCloudDriveShare(shareUrl: string, password?: string): Promise<string> {
  const driveType = detectCloudDriveType(shareUrl);

  switch (driveType) {
    case 'baidu':
      const baiduResult = await parseBaiduPanShare(shareUrl, password);
      return JSON.stringify(baiduResult, null, 2);
    case 'aliyun':
      const aliyunResult = await parseAliyunDriveShare(shareUrl, password);
      return JSON.stringify(aliyunResult, null, 2);
    default:
      return JSON.stringify(
        {
          success: false,
          driveType,
          message: `暂不支持该网盘类型，支持的网盘: 百度网盘、阿里云盘、天翼云盘等`,
          tips: '建议使用 LinkSwift 浏览器插件获取直链',
        },
        null,
        2,
      );
  }
}

export async function executeDownloadFromCloudDrive(
  directUrl: string,
  destPath: string,
  headers?: Record<string, string>,
): Promise<string> {
  return downloadFromDirectLink(directUrl, destPath, headers);
}

export async function executeGetCloudDriveInfo(shareUrl: string): Promise<string> {
  const driveType = detectCloudDriveType(shareUrl);

  const info = {
    shareUrl,
    driveType,
    supportedDrives: [
      '百度网盘 (pan.baidu.com)',
      '阿里云盘 (aliyundrive.com)',
      '天翼云盘 (cloud.189.cn)',
      '迅雷云盘 (pan.xunlei.com)',
      '夸克网盘 (pan.quark.cn)',
      '123云盘 (123pan.com)',
      '中国移动云盘 (yun.139.com)',
    ],
    note: '网盘直链获取通常需要登录态，建议使用 LinkSwift 浏览器插件配合使用',
    linkswiftRepo: 'https://github.com/hmjz100/LinkSwift',
  };

  return JSON.stringify(info, null, 2);
}
