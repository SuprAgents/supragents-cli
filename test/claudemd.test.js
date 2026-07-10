import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  loadClaudeTemplate,
  fillClaudeTemplate,
  claudeMdExists,
  claudeMdPath,
  writeClaudeMd,
  appendClaudeMd,
} from '../src/claudemd.js';
import { CODING_TEAM_DIR, MARKETING_TEAM_DIR, mkTempDir, rmDir } from './helpers.js';

test('fillClaudeTemplate substitutes tokens', () => {
  const template = loadClaudeTemplate(CODING_TEAM_DIR);
  const filled = fillClaudeTemplate(template, { projectName: 'Acme', stack: 'Next.js' });
  assert.match(filled, /# Acme/);
  assert.match(filled, /Stack: Next\.js/);
});

test('writeClaudeMd creates CLAUDE.md when none exists', async () => {
  const target = await mkTempDir();
  try {
    assert.equal(claudeMdExists(target), false);
    const template = loadClaudeTemplate(CODING_TEAM_DIR);
    writeClaudeMd(target, fillClaudeTemplate(template, { projectName: 'Acme' }));
    assert.equal(claudeMdExists(target), true);
    assert.match(fs.readFileSync(claudeMdPath(target), 'utf8'), /Acme/);
  } finally {
    await rmDir(target);
  }
});

test('appendClaudeMd appends a kit section without clobbering existing content', async () => {
  const target = await mkTempDir();
  try {
    writeClaudeMd(target, '# Existing project\n\nSome existing notes.\n');
    const template = loadClaudeTemplate(MARKETING_TEAM_DIR);
    appendClaudeMd(target, 'marketing-team', fillClaudeTemplate(template, { brandVoice: 'Bold and direct' }));

    const content = fs.readFileSync(claudeMdPath(target), 'utf8');
    assert.match(content, /Existing project/);
    assert.match(content, /Some existing notes/);
    assert.match(content, /Bold and direct/);
    assert.match(content, /supragents: marketing-team/);
  } finally {
    await rmDir(target);
  }
});
