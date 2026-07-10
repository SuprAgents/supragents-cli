// src/mcp-merge.js
// Loads a kit's mcp.template.json and merges its servers into a project's
// .mcp.json without clobbering servers the user already configured.

import fs from 'node:fs';
import path from 'node:path';

const PLACEHOLDER = (key) => `<${key}>`;

export function loadMcpTemplate(kitDir) {
  const templatePath = path.join(kitDir, 'mcp', 'mcp.template.json');
  if (!fs.existsSync(templatePath)) return null;
  return JSON.parse(fs.readFileSync(templatePath, 'utf8'));
}

/**
 * Returns the set of env var keys referenced across all servers in a
 * template, so the wizard can prompt for each one exactly once.
 */
export function collectEnvKeys(template) {
  const keys = new Set();
  const servers = template?.mcpServers ?? {};
  for (const server of Object.values(servers)) {
    for (const key of Object.keys(server.env ?? {})) {
      keys.add(key);
    }
  }
  return [...keys];
}

/**
 * Fills a template's env blocks using provided values; blank/missing
 * values become a visible placeholder the user can find and replace later.
 *
 * @param {object} template parsed mcp.template.json
 * @param {Record<string,string>} envValues map of env key -> value (may be blank)
 */
export function fillTemplate(template, envValues = {}) {
  const filled = JSON.parse(JSON.stringify(template));
  const servers = filled.mcpServers ?? {};
  for (const server of Object.values(servers)) {
    if (!server.env) continue;
    for (const key of Object.keys(server.env)) {
      const value = envValues[key];
      server.env[key] = value && value.trim() !== '' ? value : PLACEHOLDER(key);
    }
  }
  return filled;
}

/**
 * Merges `newServers` (a { mcpServers: {...} } object) into an existing
 * .mcp.json config, WITHOUT overwriting any server the config already has.
 *
 * @returns {{ merged: object, added: string[], skipped: string[] }}
 */
export function mergeMcpConfig(existingConfig, filledTemplate) {
  const merged = existingConfig ? JSON.parse(JSON.stringify(existingConfig)) : {};
  if (!merged.mcpServers) merged.mcpServers = {};

  const added = [];
  const skipped = [];

  const incoming = filledTemplate?.mcpServers ?? {};
  for (const [name, config] of Object.entries(incoming)) {
    if (Object.prototype.hasOwnProperty.call(merged.mcpServers, name)) {
      skipped.push(name);
      continue;
    }
    merged.mcpServers[name] = config;
    added.push(name);
  }

  return { merged, added, skipped };
}

export function readMcpConfig(targetDir) {
  const file = path.join(targetDir, '.mcp.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeMcpConfig(targetDir, config) {
  const file = path.join(targetDir, '.mcp.json');
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
}
