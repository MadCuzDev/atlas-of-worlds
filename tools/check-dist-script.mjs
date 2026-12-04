// Gate: the built dist/index.html must contain only scripts that parse.
// The whole game is concatenated into one <script>, so a single stray token
// makes the page blank with no visible error. Run after `py build.py`.
//   node tools/check-dist-script.mjs dist/index.html
import fs from 'node:fs';
const p = process.argv[2];
if (!p) { console.error('usage: node tools/check-dist-script.mjs <dist/index.html>'); process.exit(2); }
const html = fs.readFileSync(p, 'utf8');
const re = /<script>([\s\S]*?)<\/script>/g;
let m, i = 0, bad = 0;
while ((m = re.exec(html))) {
  i++;
  const body = m[1];
  try {
    new Function(body);
  } catch (e) {
    bad++;
    console.log(`script #${i} (len ${body.length}): ${e.message}`);
  }
}
console.log(JSON.stringify({ file: p, scripts: i, syntaxErrors: bad }));
if (bad) process.exit(1);
