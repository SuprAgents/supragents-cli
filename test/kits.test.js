import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveKitsDir, listKits, getKit } from '../src/kits.js';
import { FIXTURES_DIR, mkTempDir, rmDir } from './helpers.js';

test('resolveKitsDir picks up --kits-dir flag first', () => {
  const dir = resolveKitsDir({ kitsDirFlag: FIXTURES_DIR });
  assert.equal(dir, FIXTURES_DIR);
});

test('resolveKitsDir picks up SUPRAGENTS_KITS_DIR env var when no flag given', () => {
  const dir = resolveKitsDir({ env: { SUPRAGENTS_KITS_DIR: FIXTURES_DIR } });
  assert.equal(dir, FIXTURES_DIR);
});

test('resolveKitsDir throws a clear error when nothing resolves', async () => {
  const empty = await mkTempDir();
  try {
    assert.throws(
      () =>
        resolveKitsDir({
          kitsDirFlag: '/definitely/does/not/exist/kits',
          env: {},
          packageRoot: empty,
        }),
      /Could not find a kits directory/
    );
  } finally {
    await rmDir(empty);
  }
});

test('listKits reports correct agent/skill/command counts for fixtures', () => {
  const kits = listKits(FIXTURES_DIR);
  const names = kits.map((k) => k.name).sort();
  assert.deepEqual(names, ['coding-team', 'marketing-team']);

  const coding = getKit(FIXTURES_DIR, 'coding-team');
  assert.equal(coding.agentCount, 2);
  assert.equal(coding.skillCount, 1);
  assert.equal(coding.commandCount, 1);
  assert.equal(coding.hasMcpTemplate, false);
  assert.equal(coding.hasClaudeTemplate, true);

  const marketing = getKit(FIXTURES_DIR, 'marketing-team');
  assert.equal(marketing.agentCount, 1);
  assert.equal(marketing.skillCount, 1);
  assert.equal(marketing.commandCount, 1);
  assert.equal(marketing.hasMcpTemplate, true);
});

test('listKits tolerates a kits dir that does not exist', () => {
  assert.deepEqual(listKits('/definitely/does/not/exist'), []);
});
