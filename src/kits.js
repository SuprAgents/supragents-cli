// src/kits.js
// Discovers the kit source directory and enumerates available kits.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.resolve(__dirname, '..');

/**
 * Resolves the directory containing kit source folders (each with a
 * .claude/{agents,skills,commands} layout).
 *
 * Resolution order:
 *   1. explicit --kits-dir flag
 *   2. SUPRAGENTS_KITS_DIR env var
 *   3. ../kits relative to the installed package (monorepo layout)
 *
 * @param {{ kitsDirFlag?: string, env?: NodeJS.ProcessEnv, packageRoot?: string }} [opts]
 * @returns {string} absolute path to the kits directory
 * @throws {Error} with a clear message if no candidate directory exists
 */
export function resolveKitsDir(opts = {}) {
  const env = opts.env ?? process.env;
  const packageRoot = opts.packageRoot ?? PACKAGE_ROOT;

  const candidates = [];
  if (opts.kitsDirFlag) {
    candidates.push({ source: '--kits-dir flag', dir: path.resolve(opts.kitsDirFlag) });
  }
  if (env.SUPRAGENTS_KITS_DIR) {
    candidates.push({
      source: 'SUPRAGENTS_KITS_DIR env var',
      dir: path.resolve(env.SUPRAGENTS_KITS_DIR),
    });
  }
  candidates.push({
    source: 'default (../kits relative to package)',
    dir: path.resolve(packageRoot, '..', 'kits'),
  });

  for (const candidate of candidates) {
    if (fs.existsSync(candidate.dir) && fs.statSync(candidate.dir).isDirectory()) {
      return candidate.dir;
    }
  }

  const tried = candidates.map((c) => `  - ${c.source}: ${c.dir}`).join('\n');
  throw new Error(
    `Could not find a kits directory. Tried:\n${tried}\n\n` +
      'Pass --kits-dir <path>, set SUPRAGENTS_KITS_DIR, or run from within the supragents monorepo.'
  );
}

function countFilesRecursive(dir, predicate = () => true) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += countFilesRecursive(full, predicate);
    } else if (predicate(entry.name)) {
      count += 1;
    }
  }
  return count;
}

/**
 * @param {string} kitsDir
 * @returns {Array<{name: string, dir: string, agentCount: number, skillCount: number, commandCount: number, hasMcpTemplate: boolean, hasClaudeTemplate: boolean}>}
 */
export function listKits(kitsDir) {
  if (!fs.existsSync(kitsDir)) return [];
  const entries = fs.readdirSync(kitsDir, { withFileTypes: true }).filter((e) => e.isDirectory());

  const kits = [];
  for (const entry of entries) {
    const kitDir = path.join(kitsDir, entry.name);
    const claudeDir = path.join(kitDir, '.claude');
    if (!fs.existsSync(claudeDir)) continue; // not a kit

    const agentsDir = path.join(claudeDir, 'agents');
    const skillsDir = path.join(claudeDir, 'skills');
    const commandsDir = path.join(claudeDir, 'commands');

    const isMd = (name) => name.endsWith('.md');

    // Skills are typically directories (each containing a SKILL.md); count
    // top-level skill directories, falling back to counting .md files.
    let skillCount = 0;
    if (fs.existsSync(skillsDir)) {
      const skillEntries = fs.readdirSync(skillsDir, { withFileTypes: true });
      const dirs = skillEntries.filter((e) => e.isDirectory());
      skillCount = dirs.length > 0 ? dirs.length : skillEntries.filter((e) => isMd(e.name)).length;
    }

    kits.push({
      name: entry.name,
      dir: kitDir,
      agentCount: countFilesRecursive(agentsDir, isMd),
      skillCount,
      commandCount: countFilesRecursive(commandsDir, isMd),
      hasMcpTemplate: fs.existsSync(path.join(kitDir, 'mcp', 'mcp.template.json')),
      hasClaudeTemplate: fs.existsSync(path.join(kitDir, 'CLAUDE.template.md')),
    });
  }
  return kits;
}

export function getKit(kitsDir, name) {
  return listKits(kitsDir).find((k) => k.name === name);
}
