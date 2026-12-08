import type { ToolDefinition } from '../../types.js';
import {
  executeParseCloudDriveShare,
  executeDownloadFromCloudDrive,
  executeGetCloudDriveInfo,
} from '../CloudDriveTool.js';
import { requiredString, optionalString } from '../validate.js';

export const definitions: ToolDefinition[] = [
  {
    name: 'ParseCloudDriveShare',
    description:
      '解析网盘分享链接，获取文件信息。支持百度网盘、阿里云盘、天翼云盘、迅雷云盘、夸克网盘、123云盘、中国移动云盘等主流网盘。注意：实际获取直链需要登录态，建议配合 LinkSwift 浏览器插件使用。',
    parameters: {
      type: 'object',
      properties: {
        shareUrl: {
          type: 'string',
          description: '网盘分享链接 (如: https://pan.baidu.com/s/xxxxx)',
        },
        password: {
          type: 'string',
          description: '提取码/分享密码 (可选)',
        },
      },
      required: ['shareUrl'],
    },
    execute: async (args) => {
      const shareUrl = requiredString(args, 'shareUrl');
      const password = optionalString(args, 'password');
      return executeParseCloudDriveShare(shareUrl, password);
    },
  },
  {
    name: 'DownloadFromCloudDrive',
    description:
      '使用直链下载网盘文件到本地。需要提供有效的直链地址（通常通过 LinkSwift 等工具获取）。支持自定义请求头，用于认证和防盗链。',
    parameters: {
      type: 'object',
      properties: {
        directUrl: {
          type: 'string',
          description: '网盘文件的直链地址',
        },
        destPath: {
          type: 'string',
          description: '本地保存路径',
        },
        headers: {
          type: 'object',
          description: '自定义请求头 (可选，用于认证或防盗链)',
        },
      },
      required: ['directUrl', 'destPath'],
    },
    execute: async (args) => {
      const directUrl = requiredString(args, 'directUrl');
      const destPath = requiredString(args, 'destPath');
      const headers = args['headers'] as Record<string, string> | undefined;
      return executeDownloadFromCloudDrive(directUrl, destPath, headers);
    },
  },
  {
    name: 'GetCloudDriveInfo',
    description: '获取网盘工具信息和使用说明。显示支持的网盘类型、使用建议和 LinkSwift 插件信息。',
    parameters: {
      type: 'object',
      properties: {
        shareUrl: {
          type: 'string',
          description: '网盘分享链接 (用于识别网盘类型)',
        },
      },
      required: ['shareUrl'],
    },
    execute: async (args) => {
      const shareUrl = requiredString(args, 'shareUrl');
      return executeGetCloudDriveInfo(shareUrl);
    },
  },
];
