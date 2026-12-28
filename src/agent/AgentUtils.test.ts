import { describe, it, expect } from 'vitest';
import { estimateMessageTokens, IMAGE_TOKEN_ESTIMATE, userInputText } from './AgentUtils.js';
import type { LLMMessage } from './LLMClient.js';

/**
 * Only the multimodal helpers are covered here.
 *
 * `userInputText()` is the seam that lets a block-carrying request pass through
 * everything that assumes text (Gateway payload, trace name, ToT, Planner).
 * `estimateMessageTokens()` decides when history gets dropped, and images are
 * the one block type whose token cost cannot be derived from its string length.
 */
describe('userInputText', () => {
  it('passes a plain string through unchanged', () => {
    expect(userInputText('fix the bug')).toBe('fix the bug');
  });

  it('joins text blocks', () => {
    const input = [
      { type: 'text' as const, text: 'line one' },
      { type: 'text' as const, text: 'line two' },
    ];

    expect(userInputText(input)).toBe('line one\nline two');
  });

  it('counts images so an image-only request is not read as an empty task', () => {
    const input = [{ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'x' } }];

    expect(userInputText(input)).toBe('[1 image attached]');
  });

  it('pluralises the image marker', () => {
    const image = { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'x' } };

    expect(userInputText([image, image])).toBe('[2 images attached]');
  });

  it('keeps the text and the marker together', () => {
    const input = [
      { type: 'text' as const, text: 'what is this?' },
      { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'x' } },
    ];

    expect(userInputText(input)).toBe('what is this?\n[1 image attached]');
  });

  it('trims surrounding whitespace', () => {
    expect(userInputText([{ type: 'text' as const, text: '  spaced  ' }])).toBe('spaced');
  });
});

describe('estimateMessageTokens', () => {
  it('charges a fixed estimate per image, not its base64 length', () => {
    // A 4 MB PNG and a 200 byte PNG cost the same: providers downscale before
    // tokenizing. Counting the base64 would over-estimate by ~500x and make the
    // context manager drop history on every attached image.
    const small: LLMMessage[] = [
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'a' } }] },
    ];
    const large: LLMMessage[] = [
      {
        role: 'user',
        content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'a'.repeat(5_000_000) } }],
      },
    ];

    expect(estimateMessageTokens(large)).toBe(estimateMessageTokens(small));
  });

  it('adds IMAGE_TOKEN_ESTIMATE per image', () => {
    const withImage: LLMMessage[] = [
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'a' } }] },
    ];

    // estimateMessageTokens applies a 5% safety margin.
    expect(estimateMessageTokens(withImage)).toBe(Math.ceil(IMAGE_TOKEN_ESTIMATE * 1.05));
  });

  it('scales with the number of images', () => {
    const image = { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'a' } };
    const one: LLMMessage[] = [{ role: 'user', content: [image] }];
    const three: LLMMessage[] = [{ role: 'user', content: [image, image, image] }];

    expect(estimateMessageTokens(three)).toBe(estimateMessageTokens(one) * 3);
  });

  it('still counts the text that shares a message with an image', () => {
    const textOnly: LLMMessage[] = [{ role: 'user', content: 'hello world' }];
    const textAndImage: LLMMessage[] = [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'hello world' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'a' } },
        ],
      },
    ];

    expect(estimateMessageTokens(textAndImage)).toBeGreaterThan(estimateMessageTokens(textOnly));
  });
});
