import { describe, it, expect } from 'vitest';
import {
  executeParseCloudDriveShare,
  executeDownloadFromCloudDrive,
  executeGetCloudDriveInfo,
} from './CloudDriveTool.js';

describe('CloudDriveTool', () => {
  describe('executeGetCloudDriveInfo', () => {
    it('应该识别百度网盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://pan.baidu.com/s/1abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('baidu');
      expect(parsed.shareUrl).toBe('https://pan.baidu.com/s/1abc123');
      expect(parsed.supportedDrives).toContain('百度网盘 (pan.baidu.com)');
    });

    it('应该识别阿里云盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://www.aliyundrive.com/s/abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('aliyun');
      expect(parsed.linkswiftRepo).toBe('https://github.com/hmjz100/LinkSwift');
    });

    it('应该识别天翼云盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://cloud.189.cn/web/share?code=abc');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('tianyi');
    });

    it('应该识别迅雷云盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://pan.xunlei.com/s/abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('xunlei');
    });

    it('应该识别夸克网盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://pan.quark.cn/s/abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('quark');
    });

    it('应该识别123云盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://www.123pan.com/s/abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('123pan');
    });

    it('应该识别中国移动云盘链接', async () => {
      const result = await executeGetCloudDriveInfo('https://yun.139.com/w/abc123');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('caiyun');
    });

    it('应该处理未知网盘类型', async () => {
      const result = await executeGetCloudDriveInfo('https://unknown-drive.com/s/abc');
      const parsed = JSON.parse(result);

      expect(parsed.driveType).toBe('unknown');
    });
  });

  describe('executeParseCloudDriveShare', () => {
    it('应该解析百度网盘分享链接', async () => {
      const result = await executeParseCloudDriveShare('https://pan.baidu.com/s/1abc123');
      const parsed = JSON.parse(result);

      expect(parsed.shareId).toBe('1abc123');
      expect(parsed.success).toBe(false);
      expect(parsed.message).toContain('需要登录态');
    });

    it('应该处理带提取码的百度网盘链接', async () => {
      const result = await executeParseCloudDriveShare('https://pan.baidu.com/s/1abc123', 'xyz1');
      const parsed = JSON.parse(result);

      expect(parsed.shareId).toBe('1abc123');
    });

    it('应该拒绝无效的百度网盘链接', async () => {
      await expect(executeParseCloudDriveShare('https://pan.baidu.com/invalid')).rejects.toThrow(
        '无效的百度网盘分享链接',
      );
    });

    it('应该解析阿里云盘分享链接', async () => {
      const result = await executeParseCloudDriveShare('https://www.aliyundrive.com/s/abc123def');
      const parsed = JSON.parse(result);

      expect(parsed.shareId).toBe('abc123def');
      expect(parsed.success).toBe(false);
      expect(parsed.message).toContain('需要登录态');
    });

    it('应该拒绝无效的阿里云盘链接', async () => {
      await expect(executeParseCloudDriveShare('https://www.aliyundrive.com/invalid')).rejects.toThrow(
        '无效的阿里云盘分享链接',
      );
    });

    it('应该处理不支持的网盘类型', async () => {
      const result = await executeParseCloudDriveShare('https://unknown-drive.com/s/abc');
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(false);
      expect(parsed.driveType).toBe('unknown');
      expect(parsed.message).toContain('暂不支持该网盘类型');
    });
  });

  describe('executeDownloadFromCloudDrive', () => {
    it('应该验证需要有效的直链', async () => {
      // 由于实际下载需要真实的网络请求，这里只测试参数验证
      await expect(executeDownloadFromCloudDrive('invalid-url', '/tmp/test.txt')).rejects.toThrow();
    });

    // 注意：实际下载测试需要真实的直链，这里跳过
    // 在实际使用中，用户需要通过 LinkSwift 等工具获取直链
  });
});
