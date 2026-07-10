// src/copier.js
// Copies a kit's .claude/{agents,skills,commands} tree into a target project,
// never overwriting existing files unless force is set.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KIT_SUBDIRS = ['agents', 'skills', 'commands'];

export function hashContent(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function hashFile(filePath) {
  return hashContent(fs.readFileSync(filePath));
}

/**
 * Recursively lists files under `dir`, returning paths relative to `dir`.
 */
function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    const abs = path.join(dir, rel);
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const entryRel = rel ? path.join(rel, entry.name) : entry.name;
      if (entry.isDirectory()) {
        stack.push(entryRel);
      } else if (entry.isFile()) {
        results.push(entryRel);
      }
    }
  }
  return results.sort();
}

/**
 * Enumerates every file a kit would install, as { relPath, sourcePath }
 * where relPath is relative to the target project's .claude/ directory
 * (e.g. "agents/foo.md").
 */
export function listKitFiles(kitDir) {
  const claudeDir = path.join(kitDir, '.claude');
  const files = [];
  for (const sub of KIT_SUBDIRS) {
    const subDir = path.join(claudeDir, sub);
    for (const rel of walkFiles(subDir)) {
      files.push({
        relPath: path.join(sub, rel),
        sourcePath: path.join(subDir, rel),
      });
    }
  }
  return files;
}

/**
 * Copies a kit's .claude files into targetDir/.claude.
 *
 * @param {string} kitDir absolute path to the kit source directory
 * @param {string} targetDir absolute path to the target project root
 * @param {{ force?: boolean }} [opts]
 * @returns {Array<{relPath: string, status: 'installed'|'overwritten'|'skipped', hash?: string}>}
 */
export function copyKit(kitDir, targetDir, opts = {}) {
  const { force = false } = opts;
  const targetClaudeDir = path.join(targetDir, '.claude');
  const report = [];

  for (const { relPath, sourcePath } of listKitFiles(kitDir)) {
    const destPath = path.join(targetClaudeDir, relPath);
    const exists = fs.existsSync(destPath);

    if (exists && !force) {
      report.push({ relPath, status: 'skipped' });
      continue;
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const content = fs.readFileSync(sourcePath);
    fs.writeFileSync(destPath, content);
    report.push({
      relPath,
      status: exists ? 'overwritten' : 'installed',
      hash: hashContent(content),
    });
  }

  return report;
}

export { KIT_SUBDIRS };
