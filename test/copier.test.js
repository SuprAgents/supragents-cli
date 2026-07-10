import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { copyKit, listKitFiles } from '../src/copier.js';
import { CODING_TEAM_DIR, mkTempDir, rmDir } from './helpers.js';

test('listKitFiles enumerates all agent/skill/command files', () => {
  const files = listKitFiles(CODING_TEAM_DIR);
  const rels = files.map((f) => f.relPath).sort();
  assert.deepEqual(rels, [
    path.join('agents', 'architect.md'),
    path.join('agents', 'reviewer.md'),
    path.join('commands', 'ship-feature.md'),
    path.join('skills', 'tdd', 'SKILL.md'),
  ]);
});

test('copyKit installs all files into a fresh target', async () => {
  const target = await mkTempDir();
  try {
    const report = copyKit(CODING_TEAM_DIR, target);
    assert.equal(report.length, 4);
    assert.ok(report.every((r) => r.status === 'installed'));
    assert.ok(fs.existsSync(path.join(target, '.claude', 'agents', 'architect.md')));
    assert.ok(fs.existsSync(path.join(target, '.claude', 'skills', 'tdd', 'SKILL.md')));
  } finally {
    await rmDir(target);
  }
});

test('copyKit never overwrites existing files without --force', async () => {
  const target = await mkTempDir();
  try {
    copyKit(CODING_TEAM_DIR, target);
    const architectPath = path.join(target, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(architectPath, 'USER EDITED CONTENT');

    const report = copyKit(CODING_TEAM_DIR, target);
    const architectEntry = report.find((r) => r.relPath === path.join('agents', 'architect.md'));
    assert.equal(architectEntry.status, 'skipped');
    assert.equal(fs.readFileSync(architectPath, 'utf8'), 'USER EDITED CONTENT');

    // Every file already existed, so everything should be reported skipped.
    assert.ok(report.every((r) => r.status === 'skipped'));
  } finally {
    await rmDir(target);
  }
});

test('copyKit with force overwrites existing files', async () => {
  const target = await mkTempDir();
  try {
    copyKit(CODING_TEAM_DIR, target);
    const architectPath = path.join(target, '.claude', 'agents', 'architect.md');
    fs.writeFileSync(architectPath, 'USER EDITED CONTENT');

    const report = copyKit(CODING_TEAM_DIR, target, { force: true });
    const architectEntry = report.find((r) => r.relPath === path.join('agents', 'architect.md'));
    assert.equal(architectEntry.status, 'overwritten');
    assert.notEqual(fs.readFileSync(architectPath, 'utf8'), 'USER EDITED CONTENT');
  } finally {
    await rmDir(target);
  }
});
