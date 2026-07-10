// src/update.js
// `supragents update`: re-copies kit files, only overwriting files
// whose on-disk content still matches what was installed. User-modified
// files are skipped with a warning; new kit files are added.

import { resolveKitsDir, getKit } from './kits.js';
import { readManifest, planUpdate, applyUpdate } from './manifest.js';
import { color } from './prompts.js';

/**
 * @param {object} options
 * @param {string} [options.kitsDirFlag]
 * @param {string} [options.targetDir]
 * @param {string[]} [options.kits] kits to update; defaults to every kit recorded in the manifest
 */
export function runUpdate(options = {}) {
  const targetDir = options.targetDir ?? process.cwd();
  const kitsDir = resolveKitsDir({ kitsDirFlag: options.kitsDirFlag });
  const manifest = readManifest(targetDir);

  const kitNames = options.kits && options.kits.length > 0 ? options.kits : manifest.kits;
  if (kitNames.length === 0) {
    throw new Error('No kits recorded in the manifest and none specified. Run `supragents init` first, or pass --kits.');
  }

  const results = {};
  for (const kitName of kitNames) {
    const kit = getKit(kitsDir, kitName);
    if (!kit) {
      results[kitName] = { error: `kit "${kitName}" not found in ${kitsDir}` };
      continue;
    }
    const plan = planUpdate(kit.dir, targetDir, kitName, manifest);
    applyUpdate(targetDir, kitName, plan);
    results[kitName] = { plan };
  }
  return results;
}

export function printUpdateSummary(results) {
  console.log('');
  console.log(color.bold('Update summary'));
  for (const [kitName, result] of Object.entries(results)) {
    if (result.error) {
      console.log(`  ${kitName}: ${color.red(result.error)}`);
      continue;
    }
    const counts = { added: 0, updated: 0, unchanged: 0, 'skipped-modified': 0, 'skipped-untracked': 0 };
    for (const item of result.plan) counts[item.action] = (counts[item.action] ?? 0) + 1;

    console.log(`  ${color.bold(kitName)}:`);
    for (const item of result.plan) {
      if (item.action === 'unchanged') continue;
      const label =
        item.action === 'added'
          ? color.green('added')
          : item.action === 'updated'
            ? color.yellow('updated')
            : item.action === 'skipped-modified'
              ? color.red('skipped (modified by user)')
              : color.dim('skipped (untracked)');
      console.log(`    ${item.relPath}  ${label}`);
    }
    console.log(
      `    ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged, ` +
        `${counts['skipped-modified']} skipped (modified), ${counts['skipped-untracked']} skipped (untracked)`
    );
  }
  console.log('');
}
