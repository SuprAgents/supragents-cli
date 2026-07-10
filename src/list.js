// src/list.js
// `supragents list`: shows available kits and their counts.

import { resolveKitsDir, listKits } from './kits.js';
import { color } from './prompts.js';

export function runList(options = {}) {
  const kitsDir = resolveKitsDir({ kitsDirFlag: options.kitsDirFlag });
  return { kitsDir, kits: listKits(kitsDir) };
}

export function printList({ kitsDir, kits }) {
  console.log('');
  console.log(color.bold(`Available kits`) + color.dim(` (${kitsDir})`));
  if (kits.length === 0) {
    console.log('  (none found)');
    console.log('');
    return;
  }
  for (const kit of kits) {
    console.log(`  ${color.cyan(kit.name)}`);
    console.log(`    agents: ${kit.agentCount}  skills: ${kit.skillCount}  commands: ${kit.commandCount}`);
    if (kit.hasMcpTemplate) console.log('    mcp: yes');
    if (kit.hasClaudeTemplate) console.log('    claude-template: yes');
  }
  console.log('');
}
