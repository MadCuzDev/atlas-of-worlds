// One command for everything a landing has to pass. Run it before committing; the point is that no
// landing depends on remembering eleven files and their flags.
//
//   node tools/gates.mjs                 gates + deterministic build + dist syntax check
//   node tools/gates.mjs --no-build      the node gates only
//   node tools/gates.mjs --smoke=Build,Stash
//        attaches a browser-smoke claim to the run record. The runner never claims a smoke it did
//        not see: a run record without smoke means the browser screens were checked separately, or
//        not at all, and a landing that touched a screen needs one.
//
// Every run writes .atlas-runs/<utc>-<sha>.json (untracked) with the input fingerprint, per-gate
// results, build hashes and the smoke claim, so a landing can be judged after the fact without
// trusting memory. tools/gate-gaps.json lists the known unwired areas: they are printed, never
// counted as failures, because they are backlog scope rather than regressions.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const noBuild = args.includes('--no-build');
const smokeFlag = args.find(a => a.startsWith('--smoke'));
const gaps = (JSON.parse(readFileSync(`${root}tools/gate-gaps.json`, 'utf8')).gaps || []);

const gates = [
  { name: 'passive coverage', file: 'test-passive-coverage.mjs' },
  { name: 'Atlas coverage', file: 'test-atlas-coverage.mjs' },
  { name: 'Atlas Map hooks', file: 'test-atlas-maps.mjs' },
  { name: 'passive effects', file: 'test-passive-effects.mjs' },
  { name: 'gems', file: 'test-gems.mjs' },
  { name: 'gem data', file: 'test-gems-data.mjs', args: ['--offline'] },
  { name: 'gem quality data', file: 'test-gem-quality-data.mjs' },
  { name: 'gem quality scaling', file: 'test-gem-quality-scaling.mjs' },
  { name: 'gem support data', file: 'test-gem-supports-data.mjs' },
  { name: 'gem rows', file: 'test-gem-rows.mjs' },
  { name: 'stash shelves', file: 'test-stash-equipment.mjs' },
  { name: 'codex', file: 'test-codex.mjs' },
  { name: 'weapon bases', file: 'test-weapon-bases.mjs' },
  { name: 'orb of regret reachability', file: 'test-regret.mjs' },
  { name: 'gem xp pace', file: 'test-gem-xp-pace.mjs' },
  { name: 'character xp pace', file: 'test-xp-pace.mjs' },
  { name: 'essences', file: 'test-essences.mjs' },
  { name: 'campaign', file: 'test-campaign.mjs' },
  { name: 'character slots', file: 'test-characters.mjs' },
  { name: 'save roundtrip', file: 'test-save-roundtrip.mjs' },
  { name: 'item identity', file: 'test-item-identity.mjs' },
  { name: 'src syntax', file: 'check-src-syntax.mjs' },
];

const results = [];
let failures = 0;

function run(label, command, commandArgs) {
  const started = Date.now();
  const done = spawnSync(command, commandArgs, { cwd: root, encoding: 'utf8', maxBuffer: 64e6 });
  const seconds = +((Date.now() - started) / 1000).toFixed(2);
  const ok = done.status === 0;
  if (!ok) failures++;
  // Gates that could not run their deepest checks (missing dev-machine PoEDB cache on CI)
  // print CACHE-SKIP; the record keeps that visible so a green run never overstates itself.
  const output = `${done.stdout || ''}${done.stderr || ''}`;
  const cacheSkip = /\bCACHE-SKIP\b/.test(output);
  results.push({ name: label, ok, seconds, ...(cacheSkip ? { cacheSkip: true } : {}) });
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label.padEnd(28)} ${String(seconds).padStart(5)}s${cacheSkip ? '  CACHE-SKIP' : ''}`);
  if (!ok) {
    console.log(`      $ ${command} ${commandArgs.join(' ')}`);
    for (const line of output.trim().split('\n').slice(-40))
      console.log('      ' + line);
  }
  return ok;
}

for (const gate of gates) run(gate.name, 'node', [`tools/${gate.file}`, ...(gate.args || [])]);

// The shipped page has to be reproducible: the same src must build to the same bytes, and the built
// script has to parse on its own, since no vm suite ever reads dist/index.html.
let build = null;
if (!noBuild) {
  const python = spawnSync('py', ['--version'], { cwd: root, encoding: 'utf8' }).status === 0 ? 'py' : 'python';
  const built = [];
  for (let pass = 0; pass < 2; pass++) {
    const out = spawnSync(python, ['build.py'], { cwd: root, encoding: 'utf8', maxBuffer: 64e6 });
    if (out.status !== 0) {
      failures++;
      results.push({ name: 'build', ok: false, seconds: 0 });
      console.log(`FAIL  build                        -  ${python} build.py failed`);
      for (const line of `${out.stdout || ''}${out.stderr || ''}`.trim().split('\n').slice(-20))
        console.log('      ' + line);
      break;
    }
    built.push(createHash('sha256').update(readFileSync(`${root}dist/index.html`)).digest('hex'));
  }
  if (built.length === 2) {
    const parity = built[0] === built[1];
    if (!parity) failures++;
    results.push({ name: 'build parity', ok: parity, seconds: 0 });
    console.log(`${parity ? 'ok  ' : 'FAIL'}  ${'build parity'.padEnd(28)} two ${python} build.py runs, ${built[1].slice(0, 12)}${parity ? '' : ' != ' + built[0].slice(0, 12)}`);
    build = { python, sha256: built[1], bytes: readFileSync(`${root}dist/index.html`).length, parity };
    if (parity) run('dist syntax', 'node', ['tools/check-dist-script.mjs', 'dist/index.html']);
    // Parity between two fresh builds says nothing about the bytes that were committed: CI runs
    // only this suite, so a dist/index.html that no longer matches src would sail through and get
    // published. When no source input is dirty, the shipped file must be exactly what HEAD builds.
    const dirtySrc = spawnSync('git', ['status', '--porcelain', '--', 'src', 'build.py'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    const dirtyDist = spawnSync('git', ['status', '--porcelain', '--', 'dist/index.html'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    const shipped = dirtySrc ? true : !dirtyDist;
    if (!shipped) failures++;
    results.push({ name: 'committed dist', ok: shipped, seconds: 0, ...(dirtySrc ? { unchecked: 'src or build.py modified' } : {}) });
    console.log(`${shipped ? 'ok  ' : 'FAIL'}  ${'committed dist'.padEnd(28)} ${dirtySrc ? 'src/build.py dirty - not checked' : dirtyDist ? 'dist/index.html differs from a fresh build' : 'equals what HEAD builds'}`);
  }
}

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '');
const head = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
// Inputs are the sources AND the gates: a check that quietly got weaker is a changed input, and the
// record has to show which inputs a green run was earned on.
const inputs = [...readdirSync(`${root}src`), ...readdirSync(`${root}tools`)]
  .filter(name => /\.(js|mjs|html|py)$/.test(name));
const fingerprint = createHash('sha256');
for (const dir of ['src', 'tools'])
  for (const name of readdirSync(`${root}${dir}`).sort())
    if (/\.(js|mjs|html|py)$/.test(name))
      fingerprint.update(`${dir}/${name}\u0000${readFileSync(`${root}${dir}/${name}`)}`).update('\u0000');

const record = {
  id: `${stamp}-${head}`,
  startedAt: new Date().toISOString(),
  head,
  inputFingerprint: fingerprint.digest('hex'),
  gates: results,
  cacheSkips: results.filter(r => r.cacheSkip).map(r => r.name),
  build,
  gaps: gaps.map(gap => gap.id),
  smoke: smokeFlag ? { screens: smokeFlag.slice(7).replace(/^=/, '').split(',').map(s => s.trim()).filter(Boolean), claimedAt: new Date().toISOString() } : null,
  passed: failures === 0,
};
mkdirSync(`${root}.atlas-runs`, { recursive: true });
writeFileSync(`${root}.atlas-runs/${record.id}.json`, JSON.stringify(record, null, 1));

const passed = results.length - failures;
console.log(`\n${passed} passed${failures ? `, ${failures} FAILED` : ''}; ${gaps.length} documented gaps (not checked, see docs/BACKLOG.md)`);
console.log(`RECORD ${record.id} fingerprint=${record.inputFingerprint.slice(0, 12)} gates=${passed}/${results.length} gaps=${gaps.length}` +
  `${record.cacheSkips.length ? ` cache-skip=${record.cacheSkips.join(',')}` : ''}` +
  `${record.smoke ? ` smoke=${record.smoke.screens.join(',')}` : ' smoke=none claimed'}`);
process.exit(failures ? 1 : 0);
