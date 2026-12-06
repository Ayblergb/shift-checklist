// Shared by tools/stamp-sw.mjs and tests/sw.test.mjs: reads sw.js and fingerprints its files.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SW = join(ROOT, 'sw.js');
export const VERSION_RE = /const VERSION = '([^']*)';/;

export function readSw() {
  const src = readFileSync(SW, 'utf8');
  const list = src.match(/const FILES = \[([\s\S]*?)\];/);
  if (!list) throw new Error('FILES list not found in sw.js');
  const files = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const v = src.match(VERSION_RE);
  return { src, files, version: v ? v[1] : null };
}

/** sc- plus the first 12 hex of a SHA-256 over every cached file's name and bytes. */
export function fingerprint(files) {
  const h = createHash('sha256');
  files.filter((f) => f !== './').forEach((f) => {
    h.update(f); h.update('\0');
    h.update(readFileSync(join(ROOT, f))); h.update('\0');
  });
  return 'sc-' + h.digest('hex').slice(0, 12);
}
