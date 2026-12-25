/**
 * Configuration commands: /model, /config, /reload, /mcp
 */
import type { CommandContext, DispatchResult } from './types.js';
import { config, getMcpServers, reloadConfig, saveMcpServers, saveModel } from '../agent/config.js';
import { getPreset, presetConfig, presetNames } from '../mcp/presets.js';
import { validateMcpConfig } from '../mcp/types.js';

export async function cmdModel(line: string, ctx: CommandContext): Promise<DispatchResult> {
  const model = line.slice(7).trim();
  if (!model) {
    console.log(`  Current model: ${config.model}`);
  } else {
    config.model = model;
    // Persist so the choice survives a restart.
    await saveModel(model);
    console.log(`  Model set to: ${model} (saved)`);
  }
  ctx.ui.promptUser();
  return { handled: true };
}

export function cmdConfig(ctx: CommandContext): DispatchResult {
  console.log('\n  Current Configuration:');
  console.log(`  Model: ${config.model}`);
  console.log(`  Base URL: ${config.baseURL}`);
  console.log(`  Max Tokens: ${config.maxTokens.toLocaleString()}`);
  console.log(`  Provider: ${config.provider}`);
  console.log(`  API Key: ${config.apiKey ? '********' : '(not set)'}`);
  console.log('');
  ctx.ui.promptUser();
  return { handled: true };
}

export async function cmdReload(ctx: CommandContext): Promise<DispatchResult> {
  await reloadConfig();
  console.log('  Configuration reloaded from disk.');
  ctx.ui.promptUser();
  return { handled: true };
}

export function cmdMcp(ctx: CommandContext): DispatchResult {
  const servers = getMcpServers();
  const serverNames = Object.keys(servers);
  if (serverNames.length === 0) {
    console.log('  No MCP servers configured.');
  } else {
    console.log(`\n  MCP Servers (${serverNames.length}):`);
    for (const name of serverNames) {
      const s = servers[name];
      console.log(`  · ${name}`);
      console.log(`    ${s.command} ${s.args?.join(' ') || ''}`);
    }
    console.log('');
  }
  ctx.ui.promptUser();
  return { handled: true };
}

/** Names offered as presets, so `/mcp preset` can list them. */
function presetLabel(name: string): string {
  const preset = getPreset(name);
  if (!preset) return name;
  const attribution = preset.attribution ? `  [${preset.attribution.license} · ${preset.attribution.url}]` : '';
  return `${name}${attribution}`;
}

/**
 * `/mcp preset` and `/mcp add <preset> [alternative]` — register a known MCP server.
 *
 * Adding writes `~/.codeyang/config.json` through `saveMcpServers`, so the server is
 * started on the next launch; this does not hot-connect it to the running session.
 */
export async function cmdMcpAdd(rest: string, ctx: CommandContext): Promise<DispatchResult> {
  const [name, alternative] = rest.trim().split(/\s+/).filter(Boolean);
  if (!name) {
    console.log('  Usage: /mcp add <preset> [alternative]');
    console.log('  Presets:');
    for (const preset of presetNames()) console.log(`    ${presetLabel(preset)}`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  const preset = getPreset(name);
  if (!preset) {
    console.log(`  Unknown preset: ${name}`);
    console.log(`  Available: ${presetNames().join(', ') || '(none)'}`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  const cfg = presetConfig(name, alternative);
  if (!cfg) {
    const labels = preset.alternatives?.map((item) => item.label).join(', ') ?? '(none)';
    console.log(`  Unknown alternative for ${name}: ${alternative}`);
    console.log(`  Alternatives: ${labels}`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  const servers = getMcpServers();
  if (servers[name]) {
    console.log(`  ${name} is already configured. Use /mcp remove ${name} first to replace it.`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  const problems = validateMcpConfig(cfg);
  if (problems.length) {
    console.log(`  Not adding ${name}: ${problems.join('; ')}`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  servers[name] = cfg;
  await saveMcpServers(servers);
  console.log(`  Added MCP server ${name}: ${cfg.command} ${cfg.args?.join(' ') || ''}`);
  if (preset.attribution) {
    console.log(
      `  Provided by ${preset.attribution.project} (${preset.attribution.license}) — ${preset.attribution.url}`,
    );
  }
  if (preset.requires) console.log(`  Needs: ${preset.requires}`);
  console.log('  Restart codeyang to connect it.');
  ctx.ui.promptUser();
  return { handled: true };
}

/** `/mcp remove <name>` — drop a configured MCP server from the config file. */
export async function cmdMcpRemove(name: string, ctx: CommandContext): Promise<DispatchResult> {
  const servers = getMcpServers();
  const trimmed = name.trim();
  if (!trimmed || !servers[trimmed]) {
    console.log(`  No MCP server named ${trimmed || '(none)'} is configured.`);
    ctx.ui.promptUser();
    return { handled: true };
  }
  delete servers[trimmed];
  await saveMcpServers(servers);
  console.log(`  Removed MCP server ${trimmed}.`);
  console.log('  Restart codeyang to drop its tools.');
  ctx.ui.promptUser();
  return { handled: true };
}
