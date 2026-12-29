import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { parseImageInput, buildImageMessageContent } from './imageInput.js';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('imageInput', () => {
  let testDir: string;

  beforeAll(async () => {
    // Keep test artifacts out of the repo: use a temp dir and remove it afterwards.
    testDir = await mkdtemp(join(tmpdir(), 'codeyang-image-input-'));

    // Create a minimal PNG file (1x1 red pixel)
    const pngData = Buffer.from([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a, // PNG signature
      0x00,
      0x00,
      0x00,
      0x0d,
      0x49,
      0x48,
      0x44,
      0x52, // IHDR chunk
      0x00,
      0x00,
      0x00,
      0x01,
      0x00,
      0x00,
      0x00,
      0x01, // width=1, height=1
      0x08,
      0x02,
      0x00,
      0x00,
      0x00,
      0x90,
      0x77,
      0x53,
      0xde,
      0x00,
      0x00,
      0x00,
      0x0c,
      0x49,
      0x44,
      0x41, // IDAT chunk
      0x54,
      0x08,
      0xd7,
      0x63,
      0xf8,
      0xcf,
      0xc0,
      0x00,
      0x00,
      0x03,
      0x01,
      0x01,
      0x00,
      0x18,
      0xdd,
      0x8d,
      0xb4,
      0x00,
      0x00,
      0x00,
      0x00,
      0x49,
      0x45,
      0x4e, // IEND chunk
      0x44,
      0xae,
      0x42,
      0x60,
      0x82,
    ]);

    await writeFile(join(testDir, 'test.png'), pngData);
  });

  afterAll(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  test('should parse text without images', async () => {
    const result = await parseImageInput('Hello world');
    expect(result.text).toBe('Hello world');
    expect(result.images).toHaveLength(0);
  });

  test('should detect @image: syntax', async () => {
    const imagePath = join(testDir, 'test.png');
    const result = await parseImageInput(`Look at @image:${imagePath}`);

    expect(result.images).toHaveLength(1);
    expect(result.images[0].path).toBe(imagePath);
    expect(result.images[0].mediaType).toBe('image/png');
    expect(result.images[0].base64).toBeTruthy();
  });

  test('should replace @image: with placeholder in text', async () => {
    const imagePath = join(testDir, 'test.png');
    const result = await parseImageInput(`Look at @image:${imagePath} and analyze it`);

    expect(result.text).toContain('[Image: ');
    expect(result.text).toContain('test.png]');
    expect(result.text).not.toContain('@image:');
  });

  test('should handle multiple images', async () => {
    const imagePath = join(testDir, 'test.png');
    const result = await parseImageInput(`Compare @image:${imagePath} and @image:${imagePath}`);

    expect(result.images).toHaveLength(2);
  });

  test('should handle non-existent files gracefully', async () => {
    const result = await parseImageInput('Look at @image:nonexistent.png');

    expect(result.images).toHaveLength(0);
    expect(result.text).toContain('[Image not found: nonexistent.png]');
  });

  test('should handle unsupported formats', async () => {
    const result = await parseImageInput('Look at @image:file.txt');

    expect(result.images).toHaveLength(0);
    expect(result.text).toContain('file.txt');
  });

  test('should detect image media type correctly', async () => {
    const imagePath = join(testDir, 'test.png');
    const result = await parseImageInput(`@image:${imagePath}`);

    expect(result.images[0].mediaType).toBe('image/png');
  });
});

describe('buildImageMessageContent', () => {
  // This is the handoff to Agent.run(): a string when there is nothing to see,
  // blocks when there is. Returning the wrong one used to mean images were
  // silently replaced by a text marker, so both shapes are pinned here.
  const parsedWith = (count: number, text: string) => ({
    text,
    images: Array.from({ length: count }, (_, i) => ({
      path: `img${i}.png`,
      base64: 'iVBORw0KGgo=',
      mediaType: 'image/png',
    })),
  });

  test('returns a plain string when there are no images', () => {
    expect(buildImageMessageContent(parsedWith(0, 'just text'))).toBe('just text');
  });

  test('returns text and image blocks when images are attached', () => {
    const content = buildImageMessageContent(parsedWith(1, 'look at this'));

    expect(content).toEqual([
      { type: 'text', text: 'look at this' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } },
    ]);
  });

  test('omits the text block when the message is only an image', () => {
    const content = buildImageMessageContent(parsedWith(1, '   '));

    expect(content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } },
    ]);
  });

  test('keeps every image in order', () => {
    const content = buildImageMessageContent(parsedWith(2, 'compare'));

    expect(Array.isArray(content) && content.filter((b) => b.type === 'image')).toHaveLength(2);
  });
});
