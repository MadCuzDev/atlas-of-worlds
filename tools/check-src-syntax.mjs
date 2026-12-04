// Syntax gate for the source fragments the vm suites never evaluate.
//
// tools/test-*.mjs join the engine and data modules into one vm script, so src/ui.js
// (and any other screen module) is never parsed by a test. Two real slips got through
// that hole while still building: a stray extra ']' in a template expression and an
// unescaped apostrophe inside a single-quoted string. Both are pure syntax errors that
// `node --check` catches in milliseconds, per file, with no browser needed.
//
// Usage: node tools/check-src-syntax.mjs
// Exit 0 when every src/*.js parses on its own.

import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'src');
const files = readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
const bad = [];

for (const file of files) {
  const path = join(dir, file);
  const r = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  if (r.status !== 0) bad.push({ file, message: (r.stderr || r.stdout || '').trim().split('\n').slice(0, 6).join('\n') });
}

console.log(`src syntax check: ${files.length - bad.length}/${files.length} files parse.`);
for (const b of bad) console.error(`${b.file}:\n${b.message}`);
if (bad.length) process.exit(1);
