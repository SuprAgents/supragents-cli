import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  loadMcpTemplate,
  collectEnvKeys,
  fillTemplate,
  mergeMcpConfig,
  readMcpConfig,
  writeMcpConfig,
} from '../src/mcp-merge.js';
import { MARKETING_TEAM_DIR, mkTempDir, rmDir } from './helpers.js';

test('loadMcpTemplate reads the fixture template', () => {
  const template = loadMcpTemplate(MARKETING_TEAM_DIR);
  assert.ok(template.mcpServers.twitter);
  assert.ok(template.mcpServers.producthunt);
});

test('collectEnvKeys gathers every env key across servers', () => {
  const template = loadMcpTemplate(MARKETING_TEAM_DIR);
  const keys = collectEnvKeys(template).sort();
  assert.deepEqual(keys, ['API_KEY', 'API_SECRET_KEY', 'PRODUCTHUNT_ACCESS_TOKEN'].sort());
});

test('fillTemplate uses provided values and placeholders for blanks', () => {
  const template = loadMcpTemplate(MARKETING_TEAM_DIR);
  const filled = fillTemplate(template, { API_KEY: 'abc123' });
  assert.equal(filled.mcpServers.twitter.env.API_KEY, 'abc123');
  assert.equal(filled.mcpServers.twitter.env.API_SECRET_KEY, '<API_SECRET_KEY>');
  assert.equal(filled.mcpServers.producthunt.env.PRODUCTHUNT_ACCESS_TOKEN, '<PRODUCTHUNT_ACCESS_TOKEN>');
});

test('mergeMcpConfig adds new servers into an empty config', () => {
  const template = loadMcpTemplate(MARKETING_TEAM_DIR);
  const filled = fillTemplate(template, {});
  const { merged, added, skipped } = mergeMcpConfig(null, filled);
  assert.deepEqual(added.sort(), ['producthunt', 'twitter']);
  assert.deepEqual(skipped, []);
  assert.ok(merged.mcpServers.twitter);
});

test('mergeMcpConfig never clobbers an existing server with the same name', () => {
  const template = loadMcpTemplate(MARKETING_TEAM_DIR);
  const filled = fillTemplate(template, { API_KEY: 'new-value' });

  const existing = {
    mcpServers: {
      twitter: { command: 'custom', args: [], env: { API_KEY: 'USER_OWNED_VALUE' } },
    },
  };

  const { merged, added, skipped } = mergeMcpConfig(existing, filled);
  assert.deepEqual(added, ['producthunt']);
  assert.deepEqual(skipped, ['twitter']);
  assert.equal(merged.mcpServers.twitter.env.API_KEY, 'USER_OWNED_VALUE');
  assert.ok(merged.mcpServers.producthunt);
});

test('readMcpConfig / writeMcpConfig round-trip through a temp project', async () => {
  const target = await mkTempDir();
  try {
    assert.equal(readMcpConfig(target), null);
    const template = loadMcpTemplate(MARKETING_TEAM_DIR);
    const filled = fillTemplate(template, {});
    writeMcpConfig(target, filled);

    const reread = readMcpConfig(target);
    assert.ok(reread.mcpServers.twitter);
    assert.ok(fs.existsSync(path.join(target, '.mcp.json')));
  } finally {
    await rmDir(target);
  }
});
