// Offline cache checks: node tests/sw.test.mjs
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readSw, fingerprint, ROOT } from '../tools/swfiles.mjs';

const { files, version } = readSw();
const fails = [];

// 1. Every listed file exists (a missing one would stop the offline copy installing).
files.filter((f) => f !== './').forEach((f) => { if (!existsSync(join(ROOT, f))) fails.push(`listed in sw.js but missing: ${f}`); });

// 2. Every app script and stylesheet is listed (otherwise that screen fails offline).
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
[...walk('js'), ...walk('css'), ...walk('icons')].filter((f) => /\.(js|css|png)$/.test(f))
  .forEach((f) => { if (!files.includes(f)) fails.push(`not in sw.js FILES: ${f}`); });
['./', 'index.html', 'manifest.webmanifest'].forEach((f) => { if (!files.includes(f)) fails.push(`not in sw.js FILES: ${f}`); });

// 3. VERSION matches the files, so a change can't ship without phones updating.
const want = fingerprint(files);
if (version !== want) fails.push(`sw.js VERSION is ${version} but the files say ${want}. Run: node tools/stamp-sw.mjs`);

if (fails.length) { console.error(fails.map((f) => `FAIL  ${f}`).join('\n')); process.exit(1); }
console.log(`sw: all checks passed (${files.length} files, ${version})`);
