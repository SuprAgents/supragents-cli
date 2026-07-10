import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { FIXTURES_DIR, mkTempDir, rmDir } from './helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(__dirname, '..', 'bin', 'supragents.js');

function runCli(args, cwd) {
  return spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env },
  });
}

test('e2e: init --kits coding-team --yes installs files into a fresh project', async () => {
  const target = await mkTempDir('supragents-e2e-');
  try {
    const result = runCli(['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes'], target);
    assert.equal(result.status, 0, result.stderr);

    assert.ok(fs.existsSync(path.join(target, '.claude', 'agents', 'architect.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude', 'agents', 'reviewer.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude', 'skills', 'tdd', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude', 'commands', 'ship-feature.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude', '.supragents-manifest.json')));
    // coding-team fixture has no mcp template, and CLAUDE.md creation is
    // skipped in non-interactive mode (no values to fill in), so no
    // .mcp.json is expected here.
    assert.ok(result.stdout.includes('installed'));
  } finally {
    await rmDir(target);
  }
});

test('e2e: re-running init --yes skips existing files without --force', async () => {
  const target = await mkTempDir('supragents-e2e-');
  try {
    runCli(['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes'], target);
    const architectPath = path.join(target, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(architectPath, 'USER EDIT');

    const result = runCli(['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes'], target);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(architectPath, 'utf8'), 'USER EDIT');
    assert.match(result.stdout, /skipped/);
  } finally {
    await rmDir(target);
  }
});

test('e2e: init --force overwrites existing files', async () => {
  const target = await mkTempDir('supragents-e2e-');
  try {
    runCli(['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes'], target);
    const architectPath = path.join(target, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(architectPath, 'USER EDIT');

    const result = runCli(
      ['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes', '--force'],
      target
    );
    assert.equal(result.status, 0, result.stderr);
    assert.notEqual(fs.readFileSync(architectPath, 'utf8'), 'USER EDIT');
  } finally {
    await rmDir(target);
  }
});

test('e2e: init with marketing-team writes .mcp.json non-interactively', async () => {
  const target = await mkTempDir('supragents-e2e-');
  try {
    const result = runCli(
      ['init', '--kits-dir', FIXTURES_DIR, '--kits', 'marketing-team', '--yes'],
      target
    );
    assert.equal(result.status, 0, result.stderr);
    const mcpPath = path.join(target, '.mcp.json');
    assert.ok(fs.existsSync(mcpPath));
    const mcp = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
    assert.ok(mcp.mcpServers.twitter);
    assert.ok(mcp.mcpServers.producthunt);
  } finally {
    await rmDir(target);
  }
});

test('e2e: list command prints kit counts', () => {
  const result = runCli(['list', '--kits-dir', FIXTURES_DIR], process.cwd());
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /coding-team/);
  assert.match(result.stdout, /marketing-team/);
});

test('e2e: update re-copies unmodified files and skips user-modified ones', async () => {
  const target = await mkTempDir('supragents-e2e-');
  try {
    runCli(['init', '--kits-dir', FIXTURES_DIR, '--kits', 'coding-team', '--yes'], target);

    const reviewerPath = path.join(target, '.claude', 'agents', 'reviewer.md');
    fs.writeFileSync(reviewerPath, 'USER EDIT TO REVIEWER');

    const result = runCli(['update', '--kits-dir', FIXTURES_DIR], target);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(reviewerPath, 'utf8'), 'USER EDIT TO REVIEWER');
    assert.match(result.stdout, /modified/);
  } finally {
    await rmDir(target);
  }
});

test('e2e: --help and --version work', () => {
  const help = runCli(['--help'], process.cwd());
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage/);

  const version = runCli(['--version'], process.cwd());
  assert.equal(version.status, 0);
  assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+$/);
});
