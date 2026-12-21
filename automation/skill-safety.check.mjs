// Guards the vendored ui-ux-pro-max skill: fails on network/shell calls in its scripts or on any file change.
// Run: node automation/skill-safety.check.mjs   (first run prints the hash; paste it into EXPECTED)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = '.claude/skills/ui-ux-pro-max';
const EXPECTED = '13b80758f862ef954c39d7a1d78632fee8b70b9b50884c808f3de0c95529d751'; // ui-ux-pro-max @ 379cf5c, 2026-12-21
const RISKY = /\b(import|from)\s+(requests|urllib\.request|http\.client|socket|subprocess|ftplib|smtplib)\b|os\.(system|popen|exec)|\b(eval|exec)\s*\(/;

const files = [];
const walk = d => readdirSync(d).forEach(n => {
  const p = join(d, n);
  if (n === '__pycache__') return;
  if (statSync(p).isDirectory()) walk(p);
  else files.push(p);
});
walk(ROOT);
files.sort();

const hash = createHash('sha256');
const bad = [];
for (const f of files) {
  const buf = readFileSync(f);
  hash.update(relative(ROOT, f).replaceAll('\\', '/') + '\0').update(buf);
  if (f.endsWith('.py')) buf.toString().split('\n').forEach((l, i) => RISKY.test(l) && bad.push(`${f}:${i + 1}: ${l.trim()}`));
}
const got = hash.digest('hex');

if (bad.length) { console.error('Risky calls:\n' + bad.join('\n')); process.exit(1); }
if (!EXPECTED) { console.log(`No EXPECTED set. Hash of ${files.length} files:\n${got}`); process.exit(0); }
if (got !== EXPECTED) { console.error(`Skill files changed. Expected ${EXPECTED}, got ${got}`); process.exit(1); }
console.log(`OK: ${files.length} files unchanged, no risky calls.`);
