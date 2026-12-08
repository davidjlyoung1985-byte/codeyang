/**
 * Image input utilities for CLI
 * Supports @image:path/to/file.jpg syntax in user messages
 */

import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { existsSync } from 'node:fs';
import picocolors from 'picocolors';

const c = picocolors;

export interface ParsedInput {
  text: string;
  images: Array<{
    path: string;
    base64: string;
    mediaType: string;
  }>;
}

/**
 * Supported image MIME types
 */
const IMAGE_MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/**
 * Parse user input for @image:path syntax and extract images
 *
 * Example:
 *   "Look at this @image:screenshot.png and tell me what you see"
 *   -> text: "Look at this [Image: screenshot.png] and tell me what you see"
 *   -> images: [{ path: 'screenshot.png', base64: '...', mediaType: 'image/png' }]
 */
export async function parseImageInput(input: string): Promise<ParsedInput> {
  const images: ParsedInput['images'] = [];
  let text = input;

  // Find all @image:path references
  const imagePattern = /@image:([^\s]+)/g;
  const matches = [...input.matchAll(imagePattern)];

  if (matches.length === 0) {
    return { text, images };
  }

  // Process each image
  for (const match of matches) {
    const fullMatch = match[0];
    const imagePath = match[1];
    const resolvedPath = resolve(imagePath);

    try {
      // Check if file exists
      if (!existsSync(resolvedPath)) {
        console.warn(c.yellow(`⚠️  Image not found: ${imagePath}`));
        text = text.replace(fullMatch, `[Image not found: ${imagePath}]`);
        continue;
      }

      // Check file extension
      const ext = extname(imagePath).toLowerCase();
      const mediaType = IMAGE_MIME_TYPES[ext];

      if (!mediaType) {
        console.warn(c.yellow(`⚠️  Unsupported image format: ${imagePath} (${ext})`));
        text = text.replace(fullMatch, `[Unsupported format: ${imagePath}]`);
        continue;
      }

      // Read and encode image
      const imageBuffer = await readFile(resolvedPath);
      const base64 = imageBuffer.toString('base64');

      // Check size (max 5MB for most LLMs)
      const sizeMB = imageBuffer.length / 1024 / 1024;
      if (sizeMB > 5) {
        console.warn(c.yellow(`⚠️  Image too large: ${imagePath} (${sizeMB.toFixed(1)}MB, max 5MB)`));
        text = text.replace(fullMatch, `[Image too large: ${imagePath}]`);
        continue;
      }

      images.push({
        path: imagePath,
        base64,
        mediaType,
      });

      // Replace @image:path with a placeholder in text
      text = text.replace(fullMatch, `[Image: ${imagePath}]`);

      console.log(c.green(`✓ Loaded image: ${imagePath} (${sizeMB.toFixed(2)}MB)`));
    } catch (error) {
      // `catch` bindings are `unknown` under `useUnknownInCatchVariables`;
      // reading `.message` straight off them is the assumption strict mode blocks.
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(c.yellow(`⚠️  Failed to load image: ${imagePath} - ${reason}`));
      text = text.replace(fullMatch, `[Failed to load: ${imagePath}]`);
    }
  }

  return { text, images };
}

/**
 * Convert parsed input to LLM message content format
 */
export function buildImageMessageContent(parsed: ParsedInput):
  | string
  | Array<{
      type: 'text' | 'image';
      text?: string;
      source?: {
        type: 'base64';
        media_type: string;
        data: string;
      };
    }> {
  // If no images, return simple text
  if (parsed.images.length === 0) {
    return parsed.text;
  }

  // Build multimodal content array
  const content: Array<{
    type: 'text' | 'image';
    text?: string;
    source?: {
      type: 'base64';
      media_type: string;
      data: string;
    };
  }> = [];

  // Add text first (if not empty)
  if (parsed.text.trim()) {
    content.push({
      type: 'text',
      text: parsed.text,
    });
  }

  // Add all images
  for (const image of parsed.images) {
    content.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: image.mediaType,
        data: image.base64,
      },
    });
  }

  return content;
}

/**
 * Display help message for image input
 */
export function showImageInputHelp(): void {
  console.log(c.bold(c.cyan('\n📷 Image Input')));
  console.log('  Use @image:path to include images in your message:\n');
  console.log(c.dim('  Examples:'));
  console.log(c.dim('    -> @image:screenshot.png What do you see?'));
  console.log(c.dim('    -> Compare @image:before.jpg and @image:after.jpg'));
  console.log(c.dim('    -> Analyze this diagram @image:diagram.png\n'));
  console.log(c.dim('  Supported formats: JPG, PNG, GIF, WebP'));
  console.log(c.dim('  Max size: 5MB per image\n'));
}
