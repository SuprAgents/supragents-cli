#!/usr/bin/env node
// Thin CLI entry point for Supragents. Parses argv and dispatches to
// src/*.js command modules.

import { runInit, printSummary } from '../src/wizard.js';
import { runUpdate, printUpdateSummary } from '../src/update.js';
import { runList, printList } from '../src/list.js';
import { color } from '../src/prompts.js';

const VERSION = '0.1.0';

const HELP = `${color.bold('supragents')} — installer for Supragents kits

${color.bold('Usage')}
  supragents <command> [options]

${color.bold('Commands')}
  init      Interactive wizard to install one or more kits into this project
  update    Re-copy kit files, skipping anything you've modified
  list      Show available kits and their agent/skill/command counts

${color.bold('Options')}
  --kits-dir <path>   Override kit source directory
                       (default: SUPRAGENTS_KITS_DIR env var, then ../kits)
  --kits <a,b>         Comma-separated kit names (skips the interactive picker)
  --yes, -y            Non-interactive: accept defaults, skip all prompts
  --force              Overwrite existing files instead of skipping them
  --help, -h           Show this help
  --version, -v        Show the installed version

${color.bold('Examples')}
  supragents init
  supragents init --kits coding-team --yes
  supragents update
  supragents list
`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--kits-dir') {
      args.kitsDir = argv[++i];
    } else if (arg === '--kits') {
      args.kits = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--yes' || arg === '-y') {
      args.yes = true;
    } else if (arg === '--force') {
      args.force = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--version' || arg === '-v') {
      args.version = true;
    } else {
      args._.push(arg);
    }
  }
  return args;
}

async function main() {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  if (args.help || argv.length === 0) {
    console.log(HELP);
    return;
  }
  if (args.version) {
    console.log(VERSION);
    return;
  }

  const command = args._[0];

  try {
    if (command === 'init') {
      const summary = await runInit({
        kitsDirFlag: args.kitsDir,
        kits: args.kits,
        yes: args.yes,
        force: args.force,
      });
      printSummary(summary);
    } else if (command === 'update') {
      const results = runUpdate({ kitsDirFlag: args.kitsDir, kits: args.kits });
      printUpdateSummary(results);
    } else if (command === 'list') {
      printList(runList({ kitsDirFlag: args.kitsDir }));
    } else {
      console.error(color.red(`Unknown command: ${command}`));
      console.log(HELP);
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(color.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
}

main();
