// test/helpers.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const FIXTURES_DIR = path.join(__dirname, 'fixtures', 'kits');
export const CODING_TEAM_DIR = path.join(FIXTURES_DIR, 'coding-team');
export const MARKETING_TEAM_DIR = path.join(FIXTURES_DIR, 'marketing-team');

export async function mkTempDir(prefix = 'supragents-test-') {
  return fs.promises.mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function rmDir(dir) {
  await fs.promises.rm(dir, { recursive: true, force: true });
}
