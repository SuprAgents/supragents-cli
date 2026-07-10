// src/claudemd.js
// Creates or appends CLAUDE.md from a kit's CLAUDE.template.md.

import fs from 'node:fs';
import path from 'node:path';

export function loadClaudeTemplate(kitDir) {
  const templatePath = path.join(kitDir, 'CLAUDE.template.md');
  if (!fs.existsSync(templatePath)) return null;
  return fs.readFileSync(templatePath, 'utf8');
}

/**
 * Fills {{PROJECT_NAME}}, {{STACK}}, {{BRAND_VOICE}} tokens in a template.
 * @param {string} template
 * @param {{ projectName?: string, stack?: string, brandVoice?: string }} values
 */
export function fillClaudeTemplate(template, values = {}) {
  const { projectName = '', stack = '', brandVoice = '' } = values;
  return template
    .replaceAll('{{PROJECT_NAME}}', projectName)
    .replaceAll('{{STACK}}', stack)
    .replaceAll('{{BRAND_VOICE}}', brandVoice);
}

export function claudeMdPath(targetDir) {
  return path.join(targetDir, 'CLAUDE.md');
}

export function claudeMdExists(targetDir) {
  return fs.existsSync(claudeMdPath(targetDir));
}

export function writeClaudeMd(targetDir, content) {
  fs.writeFileSync(claudeMdPath(targetDir), content);
}

/**
 * Appends a kit's filled template as a new section under a heading that
 * identifies the kit, so repeated appends stay legible.
 */
export function appendClaudeMd(targetDir, kitName, content) {
  const file = claudeMdPath(targetDir);
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const separator = existing.endsWith('\n') || existing === '' ? '' : '\n';
  const section = `${separator}\n<!-- supragents: ${kitName} -->\n${content}\n`;
  fs.writeFileSync(file, existing + section);
}
