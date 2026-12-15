#!/usr/bin/env node
/**
 * MW-21: App-Version mit automatisch hochgezählter dritter Stelle.
 *
 * Major und Minor stehen in package.json (z. B. 0.3.0 → „0.3“). Die dritte Stelle ist die
 * Anzahl der Commits bis HEAD; sie steigt also mit jedem Commit auf main von selbst.
 * Ohne Git-Historie (kein Git, flacher Clone) gilt die Version aus package.json.
 * `MEINWETTER_VERSION` überschreibt alles (z. B. für Tests).
 *
 * Aufruf: `node scripts/version.mjs` gibt die Version aus.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MUSTER = /^(\d+)\.(\d+)\.(\d+)$/;

function git(wurzel, ...args) {
  return execFileSync('git', args, { cwd: wurzel, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
}

/** Baut die Version aus package.json-Version und Commit-Anzahl (`null` = unbekannt). */
export function versionAus(paketVersion, commits) {
  const m = MUSTER.exec(paketVersion);
  if (!m) throw new Error(`Ungültige Version in package.json: '${paketVersion}'`);
  if (commits === null) return paketVersion;
  return `${m[1]}.${m[2]}.${commits}`;
}

/** Anzahl der Commits bis HEAD oder `null`, wenn sie nicht zuverlässig bestimmbar ist. */
export function commitAnzahl(wurzel) {
  try {
    if (git(wurzel, 'rev-parse', '--is-shallow-repository') === 'true') return null;
    const n = Number(git(wurzel, 'rev-list', '--count', 'HEAD'));
    return Number.isInteger(n) && n > 0 && n <= 65535 ? n : null;
  } catch {
    return null;
  }
}

export function appVersion(wurzel = fileURLToPath(new URL('..', import.meta.url))) {
  const env = process.env.MEINWETTER_VERSION;
  if (env) {
    if (!MUSTER.test(env)) throw new Error(`Ungültige MEINWETTER_VERSION: '${env}'`);
    return env;
  }
  const paket = JSON.parse(readFileSync(join(wurzel, 'package.json'), 'utf8'));
  return versionAus(paket.version, commitAnzahl(wurzel));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.stdout.write(appVersion() + '\n');
}
