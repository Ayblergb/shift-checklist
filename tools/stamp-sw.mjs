// Run after changing any app file: node tools/stamp-sw.mjs
// Writes the files' fingerprint into sw.js as VERSION, so phones pick up the update.
import { writeFileSync } from 'node:fs';
import { readSw, fingerprint, SW, VERSION_RE } from './swfiles.mjs';

const { src, files, version } = readSw();
const next = fingerprint(files);
if (next === version) {
  console.log(`sw.js already up to date (${version})`);
} else {
  writeFileSync(SW, src.replace(VERSION_RE, `const VERSION = '${next}';`));
  console.log(`sw.js VERSION ${version} -> ${next}`);
}
