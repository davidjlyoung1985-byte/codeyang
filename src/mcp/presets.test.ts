import { describe, expect, it } from 'vitest';
import { MCP_PRESETS, getPreset, presetConfig, presetNames } from './presets.js';
import { validateMcpConfig } from './types.js';

describe('MCP presets', () => {
  it('registers the claude-mem preset with the launch its own server.json publishes', () => {
    const preset = getPreset('claude-mem');
    expect(preset).toBeDefined();
    // server.json: npm package `claude-mem`, transport stdio, positional argument `mcp`.
    expect(preset!.config.transport).toBe('stdio');
    expect(preset!.config.args).toContain('mcp');
    expect(preset!.config.args!.join(' ')).toContain('claude-mem');
  });

  it('names the project, licence and source of every preset that has attribution', () => {
    for (const name of presetNames()) {
      const attribution = MCP_PRESETS[name]!.attribution;
      if (!attribution) continue;
      expect(attribution.project).toBeTruthy();
      expect(attribution.license).toBeTruthy();
      expect(attribution.url).toMatch(/^https:\/\//);
    }
  });

  it('produces a config that passes codeyang MCP validation for every preset and alternative', () => {
    for (const name of presetNames()) {
      const base = presetConfig(name);
      expect(validateMcpConfig(base!)).toEqual([]);
      for (const alternative of MCP_PRESETS[name]!.alternatives ?? []) {
        const cfg = presetConfig(name, alternative.label);
        expect(cfg, `${name}/${alternative.label}`).toBeDefined();
        expect(validateMcpConfig(cfg!)).toEqual([]);
      }
    }
  });

  it('returns a copy, so editing it cannot corrupt the preset table', () => {
    const cfg = presetConfig('claude-mem')!;
    cfg.args!.push('--broken');
    expect(presetConfig('claude-mem')!.args).not.toContain('--broken');
  });

  it('answers undefined for an unknown preset or alternative', () => {
    expect(getPreset('nope')).toBeUndefined();
    expect(presetConfig('nope')).toBeUndefined();
    expect(presetConfig('claude-mem', 'nope')).toBeUndefined();
  });

  it('offers the bunx alternative, since the server needs Bun anyway', () => {
    const cfg = presetConfig('claude-mem', 'bunx');
    expect(cfg?.command).toBe('bunx');
  });
});
