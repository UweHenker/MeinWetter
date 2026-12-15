import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { appVersion, versionAus } from '../../scripts/version.mjs';

describe('Versionsnummer (MW-21)', () => {
  it('TC-21.1: dritte Stelle = Anzahl der Commits, Major.Minor aus package.json', () => {
    expect(versionAus('0.3.0', 71)).toBe('0.3.71');
    expect(versionAus('1.2.5', 300)).toBe('1.2.300');
    // Ohne Git-Historie gilt package.json.
    expect(versionAus('0.3.0', null)).toBe('0.3.0');
    expect(() => versionAus('0.3', 5)).toThrow(/Ungültige Version/);
  });

  it('TC-21.2: zählt im Repository automatisch mit jedem Commit', () => {
    const flach = execFileSync('git', ['rev-parse', '--is-shallow-repository']).toString().trim();
    const v = appVersion();
    expect(v).toMatch(/^\d+\.\d+\.\d+$/);
    if (flach === 'false') {
      const n = execFileSync('git', ['rev-list', '--count', 'HEAD']).toString().trim();
      expect(v.split('.')[2]).toBe(n);
    }
  });
});
