// src/wizard.js
// Orchestrates `supragents init`: pick kits, copy files, wire .mcp.json,
// wire CLAUDE.md, print a summary.

import path from 'node:path';
import { listKits, resolveKitsDir, getKit } from './kits.js';
import { copyKit } from './copier.js';
import { recordInstall } from './manifest.js';
import {
  loadMcpTemplate,
  collectEnvKeys,
  fillTemplate,
  mergeMcpConfig,
  readMcpConfig,
  writeMcpConfig,
} from './mcp-merge.js';
import {
  loadClaudeTemplate,
  fillClaudeTemplate,
  claudeMdExists,
  writeClaudeMd,
  appendClaudeMd,
} from './claudemd.js';
import { createPrompter, color } from './prompts.js';

/**
 * @param {object} options
 * @param {string} [options.kitsDirFlag]
 * @param {string} [options.targetDir] defaults to cwd
 * @param {string[]} [options.kits] pre-selected kit names (skips the picker)
 * @param {boolean} [options.yes] skip all interactive prompts, accept defaults
 * @param {boolean} [options.force] overwrite existing files
 */
export async function runInit(options = {}) {
  const targetDir = options.targetDir ?? process.cwd();
  const kitsDir = resolveKitsDir({ kitsDirFlag: options.kitsDirFlag });
  const available = listKits(kitsDir);

  if (available.length === 0) {
    throw new Error(`No kits found in ${kitsDir}. Nothing to install.`);
  }

  const nonInteractive = Boolean(options.yes);
  const prompter = nonInteractive ? null : createPrompter();

  let selectedNames;
  if (options.kits && options.kits.length > 0) {
    selectedNames = options.kits;
  } else if (nonInteractive) {
    selectedNames = available.map((k) => k.name);
  } else {
    selectedNames = await prompter.checkbox(
      'Which kits would you like to install?',
      available.map((k) => ({
        label: `${k.name} (${k.agentCount} agents, ${k.skillCount} skills, ${k.commandCount} commands)`,
        value: k.name,
      })),
      available.map((k) => k.name)
    );
  }

  const unknown = selectedNames.filter((name) => !available.some((k) => k.name === name));
  if (unknown.length > 0) {
    if (prompter) prompter.close();
    throw new Error(`Unknown kit(s): ${unknown.join(', ')}. Available: ${available.map((k) => k.name).join(', ')}`);
  }

  const summary = { installed: [], overwritten: [], skipped: [], mcp: [], claudeMd: null };

  for (const kitName of selectedNames) {
    const kit = getKit(kitsDir, kitName);
    const report = copyKit(kit.dir, targetDir, { force: Boolean(options.force) });
    recordInstall(targetDir, kitName, report);

    for (const entry of report) {
      const tagged = { ...entry, kit: kitName };
      if (entry.status === 'installed') summary.installed.push(tagged);
      else if (entry.status === 'overwritten') summary.overwritten.push(tagged);
      else summary.skipped.push(tagged);
    }

    if (kit.hasMcpTemplate) {
      await wireMcp({ kit, targetDir, prompter, nonInteractive, summary });
    }

    if (kit.hasClaudeTemplate) {
      await wireClaudeMd({ kit, targetDir, prompter, nonInteractive, summary });
    }
  }

  if (prompter) prompter.close();
  return summary;
}

async function wireMcp({ kit, targetDir, prompter, nonInteractive, summary }) {
  const template = loadMcpTemplate(kit.dir);
  if (!template) return;

  let wantsIt = true;
  if (!nonInteractive) {
    wantsIt = await prompter.confirm(`Write .mcp.json config for ${kit.name}?`, true);
  }
  if (!wantsIt) {
    summary.mcp.push({ kit: kit.name, status: 'declined' });
    return;
  }

  const envKeys = collectEnvKeys(template);
  const envValues = {};
  if (!nonInteractive) {
    for (const key of envKeys) {
      envValues[key] = await prompter.ask(`  ${key} (leave blank to fill in later)`, '');
    }
  }

  const filled = fillTemplate(template, envValues);
  const existing = readMcpConfig(targetDir);
  const { merged, added, skipped } = mergeMcpConfig(existing, filled);
  writeMcpConfig(targetDir, merged);
  summary.mcp.push({ kit: kit.name, status: 'written', added, skipped });
}

async function wireClaudeMd({ kit, targetDir, prompter, nonInteractive, summary }) {
  const template = loadClaudeTemplate(kit.dir);
  if (!template) return;

  const exists = claudeMdExists(targetDir);

  if (exists) {
    let wantsAppend = true;
    if (!nonInteractive) {
      wantsAppend = await prompter.confirm(
        `CLAUDE.md already exists. Append ${kit.name}'s section?`,
        true
      );
    }
    if (!wantsAppend) {
      summary.claudeMd = { status: 'declined-append', kit: kit.name };
      return;
    }
    const filled = fillClaudeTemplate(template, await gatherClaudeValues(prompter, nonInteractive));
    appendClaudeMd(targetDir, kit.name, filled);
    summary.claudeMd = { status: 'appended', kit: kit.name };
    return;
  }

  let wantsCreate = true;
  if (!nonInteractive) {
    wantsCreate = await prompter.confirm('No CLAUDE.md found. Create one now?', true);
  }
  if (!wantsCreate) {
    summary.claudeMd = { status: 'declined-create', kit: kit.name };
    return;
  }
  const filled = fillClaudeTemplate(template, await gatherClaudeValues(prompter, nonInteractive));
  writeClaudeMd(targetDir, filled);
  summary.claudeMd = { status: 'created', kit: kit.name };
}

async function gatherClaudeValues(prompter, nonInteractive) {
  if (nonInteractive || !prompter) {
    return { projectName: '', stack: '', brandVoice: '' };
  }
  const projectName = await prompter.ask('  Project name', '');
  const stack = await prompter.ask('  Stack (e.g. Next.js + Postgres)', '');
  const brandVoice = await prompter.ask('  Brand voice one-liner', '');
  return { projectName, stack, brandVoice };
}

export function printSummary(summary) {
  const rows = [
    ...summary.installed.map((r) => [r.kit, r.relPath, color.green('installed')]),
    ...summary.overwritten.map((r) => [r.kit, r.relPath, color.yellow('overwritten')]),
    ...summary.skipped.map((r) => [r.kit, r.relPath, color.dim('skipped (exists)')]),
  ];

  console.log('');
  console.log(color.bold('Install summary'));
  if (rows.length === 0) {
    console.log('  (no files processed)');
  } else {
    const widths = [0, 0];
    for (const [kit, file] of rows) {
      widths[0] = Math.max(widths[0], kit.length);
      widths[1] = Math.max(widths[1], file.length);
    }
    for (const [kit, file, status] of rows) {
      console.log(`  ${kit.padEnd(widths[0])}  ${file.padEnd(widths[1])}  ${status}`);
    }
  }

  console.log('');
  console.log(
    `  ${summary.installed.length} installed, ${summary.overwritten.length} overwritten, ${summary.skipped.length} skipped`
  );

  for (const mcp of summary.mcp) {
    if (mcp.status === 'written') {
      console.log(
        `  .mcp.json: added [${mcp.added.join(', ') || 'none'}]${
          mcp.skipped.length ? `, skipped existing [${mcp.skipped.join(', ')}]` : ''
        }`
      );
    } else if (mcp.status === 'declined') {
      console.log(`  .mcp.json: skipped for ${mcp.kit} (declined)`);
    }
  }

  if (summary.claudeMd) {
    console.log(`  CLAUDE.md: ${summary.claudeMd.status} (${summary.claudeMd.kit})`);
  }

  console.log('');
  console.log(color.bold('Next steps'));
  console.log('  1. Open the project in Claude Code.');
  console.log('  2. Run /onboard (coding team) or /brand-voice (marketing team) to finish setup.');
  if (summary.mcp.some((m) => m.status === 'written')) {
    console.log('  3. Fill in any <PLACEHOLDER> values left in .mcp.json.');
  }
  console.log('');
}
