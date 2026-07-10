// src/manifest.js
// Tracks installed file hashes so `update` can distinguish untouched
// kit files (safe to refresh) from user-modified files (must skip).

import fs from 'node:fs';
import path from 'node:path';
import { hashContent, hashFile, listKitFiles } from './copier.js';

export const MANIFEST_RELPATH = path.join('.claude', '.supragents-manifest.json');

export function manifestPath(targetDir) {
  return path.join(targetDir, MANIFEST_RELPATH);
}

export function readManifest(targetDir) {
  const file = manifestPath(targetDir);
  if (!fs.existsSync(file)) {
    return { version: 1, kits: [], files: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      version: parsed.version ?? 1,
      kits: parsed.kits ?? [],
      files: parsed.files ?? {},
    };
  } catch {
    // Corrupt manifest: treat as empty rather than crashing the CLI.
    return { version: 1, kits: [], files: {} };
  }
}

export function writeManifest(targetDir, manifest) {
  const file = manifestPath(targetDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
}

/**
 * Records the files installed for a kit (from a copyKit report) into the
 * manifest, merging with any existing manifest data.
 */
export function recordInstall(targetDir, kitName, copyReport) {
  const manifest = readManifest(targetDir);
  if (!manifest.kits.includes(kitName)) manifest.kits.push(kitName);
  for (const entry of copyReport) {
    if (entry.status === 'installed' || entry.status === 'overwritten') {
      manifest.files[entry.relPath] = { hash: entry.hash, kit: kitName };
    }
  }
  writeManifest(targetDir, manifest);
  return manifest;
}

/**
 * Computes what `update` would do for a single kit without writing
 * anything, so it's easy to test and to preview.
 *
 * @returns {Array<{relPath: string, action: 'added'|'updated'|'unchanged'|'skipped-modified'|'skipped-untracked', sourcePath?: string, hash?: string}>}
 */
export function planUpdate(kitDir, targetDir, kitName, manifest) {
  const plan = [];
  for (const { relPath, sourcePath } of listKitFiles(kitDir)) {
    const destPath = path.join(targetDir, '.claude', relPath);
    const newHash = hashFile(sourcePath);
    const tracked = manifest.files[relPath];

    if (!fs.existsSync(destPath)) {
      plan.push({ relPath, action: 'added', sourcePath, hash: newHash });
      continue;
    }

    if (!tracked) {
      plan.push({ relPath, action: 'skipped-untracked', sourcePath, hash: newHash });
      continue;
    }

    const currentHash = hashFile(destPath);
    if (currentHash !== tracked.hash) {
      // User modified the file since install/last update.
      plan.push({ relPath, action: 'skipped-modified', sourcePath, hash: newHash });
      continue;
    }

    if (newHash === tracked.hash) {
      plan.push({ relPath, action: 'unchanged', sourcePath, hash: newHash });
    } else {
      plan.push({ relPath, action: 'updated', sourcePath, hash: newHash });
    }
  }
  return plan;
}

/**
 * Applies a planUpdate() result to disk and updates the manifest.
 */
export function applyUpdate(targetDir, kitName, plan) {
  const manifest = readManifest(targetDir);
  if (!manifest.kits.includes(kitName)) manifest.kits.push(kitName);

  for (const item of plan) {
    if (item.action === 'added' || item.action === 'updated') {
      const destPath = path.join(targetDir, '.claude', item.relPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(item.sourcePath, destPath);
      manifest.files[item.relPath] = { hash: item.hash, kit: kitName };
    }
  }
  writeManifest(targetDir, manifest);
  return manifest;
}

export { hashContent, hashFile };
