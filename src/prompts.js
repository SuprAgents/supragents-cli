// src/prompts.js
// Minimal terminal prompt + ANSI color helpers. No external dependencies.

import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const isTTY = Boolean(stdout && stdout.isTTY);

function wrap(code) {
  return (text) => (isTTY ? `[${code}m${text}[0m` : String(text));
}

export const color = {
  bold: wrap('1'),
  dim: wrap('2'),
  red: wrap('31'),
  green: wrap('32'),
  yellow: wrap('33'),
  blue: wrap('34'),
  cyan: wrap('36'),
};

export function createPrompter() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  return {
    async ask(question, defaultValue = '') {
      const suffix = defaultValue ? ` (${defaultValue})` : '';
      const answer = (await rl.question(`${question}${suffix}: `)).trim();
      return answer === '' ? defaultValue : answer;
    },
    async confirm(question, defaultYes = true) {
      const hint = defaultYes ? 'Y/n' : 'y/N';
      const answer = (await rl.question(`${question} [${hint}]: `)).trim().toLowerCase();
      if (answer === '') return defaultYes;
      return answer === 'y' || answer === 'yes';
    },
    /**
     * Presents a numbered checklist and returns the chosen items.
     * @param {string} question
     * @param {{label: string, value: string}[]} choices
     * @param {string[]} [defaults] values pre-selected when user presses enter
     */
    async checkbox(question, choices, defaults = []) {
      console.log(question);
      choices.forEach((c, i) => console.log(`  ${color.cyan(String(i + 1))}) ${c.label}`));
      console.log('  (comma-separated numbers, "a" for all, enter for default)');
      const defaultIdx = choices
        .map((c, i) => (defaults.includes(c.value) ? i + 1 : null))
        .filter((v) => v !== null)
        .join(',');
      const answer = (await rl.question(`Selection${defaultIdx ? ` (${defaultIdx})` : ''}: `)).trim();
      const raw = answer === '' ? defaultIdx : answer;
      if (raw === '' || raw === undefined) return [];
      if (raw.toLowerCase() === 'a' || raw.toLowerCase() === 'all') {
        return choices.map((c) => c.value);
      }
      const indices = raw
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= choices.length);
      const seen = new Set();
      const result = [];
      for (const idx of indices) {
        const value = choices[idx - 1].value;
        if (!seen.has(value)) {
          seen.add(value);
          result.push(value);
        }
      }
      return result;
    },
    close() {
      rl.close();
    },
  };
}
