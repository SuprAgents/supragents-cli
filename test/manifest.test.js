import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { copyKit } from '../src/copier.js';
import {
  recordInstall,
  readManifest,
  planUpdate,
  applyUpdate,
  manifestPath,
} from '../src/manifest.js';
import { CODING_TEAM_DIR, mkTempDir, rmDir } from './helpers.js';

test('recordInstall writes a manifest with hashes for installed files', async () => {
  const target = await mkTempDir();
  try {
    const report = copyKit(CODING_TEAM_DIR, target);
    recordInstall(target, 'coding-team', report);

    assert.ok(fs.existsSync(manifestPath(target)));
    const manifest = readManifest(target);
    assert.deepEqual(manifest.kits, ['coding-team']);
    assert.ok(manifest.files[path.join('agents', 'architect.md')].hash);
  } finally {
    await rmDir(target);
  }
});

test('planUpdate: unmodified file with no source changes is unchanged', async () => {
  const target = await mkTempDir();
  try {
    const report = copyKit(CODING_TEAM_DIR, target);
    const manifest = recordInstall(target, 'coding-team', report);
    const plan = planUpdate(CODING_TEAM_DIR, target, 'coding-team', manifest);
    const architect = plan.find((p) => p.relPath === path.join('agents', 'architect.md'));
    assert.equal(architect.action, 'unchanged');
  } finally {
    await rmDir(target);
  }
});

test('planUpdate: user-modified file is flagged skipped-modified and left alone', async () => {
  const target = await mkTempDir();
  try {
    const report = copyKit(CODING_TEAM_DIR, target);
    const manifest = recordInstall(target, 'coding-team', report);

    const architectPath = path.join(target, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(architectPath, 'USER EDITED CONTENT');

    const plan = planUpdate(CODING_TEAM_DIR, target, 'coding-team', manifest);
    const architect = plan.find((p) => p.relPath === path.join('agents', 'architect.md'));
    assert.equal(architect.action, 'skipped-modified');

    applyUpdate(target, 'coding-team', plan);
    assert.equal(fs.readFileSync(architectPath, 'utf8'), 'USER EDITED CONTENT');
  } finally {
    await rmDir(target);
  }
});

test('planUpdate: source file changed upstream and untouched locally gets updated', async () => {
  const target = await mkTempDir();
  const scratchKit = await mkTempDir('supragents-kit-');
  try {
    // Build a mutable copy of the fixture kit so we can simulate an upstream change.
    fs.cpSync(CODING_TEAM_DIR, scratchKit, { recursive: true });

    const report = copyKit(scratchKit, target);
    const manifest = recordInstall(target, 'coding-team', report);

    // Simulate a kit update upstream.
    const sourceArchitect = path.join(scratchKit, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(sourceArchitect, '# Architect v2\n\nUpdated fixture content.\n');

    const plan = planUpdate(scratchKit, target, 'coding-team', manifest);
    const architect = plan.find((p) => p.relPath === path.join('agents', 'architect.md'));
    assert.equal(architect.action, 'updated');

    applyUpdate(target, 'coding-team', plan);
    const destContent = fs.readFileSync(path.join(target, '.claude', 'agents', 'architect.md'), 'utf8');
    assert.equal(destContent, '# Architect v2\n\nUpdated fixture content.\n');
  } finally {
    await rmDir(target);
    await rmDir(scratchKit);
  }
});

test('planUpdate: new file in kit not previously installed is added', async () => {
  const target = await mkTempDir();
  const scratchKit = await mkTempDir('supragents-kit-');
  try {
    fs.cpSync(CODING_TEAM_DIR, scratchKit, { recursive: true });
    const report = copyKit(scratchKit, target);
    const manifest = recordInstall(target, 'coding-team', report);

    const newAgentPath = path.join(scratchKit, '.claude', 'agents', 'new-agent.md');
    fs.writeFileSync(newAgentPath, '# New agent\n');

    const plan = planUpdate(scratchKit, target, 'coding-team', manifest);
    const added = plan.find((p) => p.relPath === path.join('agents', 'new-agent.md'));
    assert.equal(added.action, 'added');

    applyUpdate(target, 'coding-team', plan);
    assert.ok(fs.existsSync(path.join(target, '.claude', 'agents', 'new-agent.md')));
  } finally {
    await rmDir(target);
    await rmDir(scratchKit);
  }
});

test('planUpdate: file that exists but was never tracked is skipped-untracked', async () => {
  const target = await mkTempDir();
  try {
    // Pre-create a file at the destination path without going through copyKit/manifest.
    fs.mkdirSync(path.join(target, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(target, '.claude', 'agents', 'architect.md'), 'pre-existing, untracked');

    const manifest = readManifest(target); // empty manifest
    const plan = planUpdate(CODING_TEAM_DIR, target, 'coding-team', manifest);
    const architect = plan.find((p) => p.relPath === path.join('agents', 'architect.md'));
    assert.equal(architect.action, 'skipped-untracked');
  } finally {
    await rmDir(target);
  }
});
