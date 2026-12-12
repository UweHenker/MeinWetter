import { describe, expect, it } from 'vitest';
import { formatNumber } from './format';

describe('formatNumber (TC-01.2 Beispieltest)', () => {
  it('nutzt das Dezimalkomma', () => {
    expect(formatNumber(12.5)).toBe('12,5');
  });

  it('rundet auf die gewünschten Nachkommastellen', () => {
    expect(formatNumber(1.2345, 2)).toBe('1,23');
    expect(formatNumber(-0.04, 1)).toBe('-0,0');
  });

  it('zeigt fehlende Werte als Gedankenstrich statt 0', () => {
    expect(formatNumber(null)).toBe('–');
    expect(formatNumber(undefined)).toBe('–');
    expect(formatNumber(Number.NaN)).toBe('–');
  });
});
