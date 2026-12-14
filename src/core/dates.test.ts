import { describe, expect, it } from 'vitest';
import {
  addDays,
  hoursInDay,
  nowIn,
  relativeDayLabel,
  timeOf,
  todayIn,
  validateReviewDate,
} from './dates';

describe('Datumsfunktionen', () => {
  it('addDays über Monats- und Jahresgrenzen', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('TC-09.6 Tage der Zeitumstellung haben 23 bzw. 25 Stunden', () => {
    expect(hoursInDay('2026-03-29', 'Europe/Berlin')).toBe(23);
    expect(hoursInDay('2026-10-25', 'Europe/Berlin')).toBe(25);
    expect(hoursInDay('2026-12-13', 'Europe/Berlin')).toBe(24);
    expect(hoursInDay('2026-03-29', 'Asia/Tokyo')).toBe(24);
  });

  it('TC-04.6 heute/jetzt in der Zeitzone des Orts, nicht des Geräts', () => {
    const instant = new Date('2026-12-13T20:30:00Z');
    expect(todayIn('Europe/Berlin', instant)).toBe('2026-12-13');
    expect(todayIn('Asia/Tokyo', instant)).toBe('2026-12-14');
    expect(nowIn('Asia/Tokyo', instant)).toBe('2026-12-14T05:30');
  });

  it('TC-07.5 Rückblick nur für gestern bis vor 7 Tagen', () => {
    const today = '2026-12-14';
    expect(validateReviewDate('2026-12-13', today).ok).toBe(true);
    expect(validateReviewDate('2026-12-07', today).ok).toBe(true);
    expect(validateReviewDate('2026-12-06', today).ok).toBe(false);
    expect(validateReviewDate('2026-12-14', today).ok).toBe(false);
    expect(validateReviewDate('2026-12-15', today).ok).toBe(false);
    expect(validateReviewDate('13.12.2026', today).ok).toBe(false);
  });

  it('relative Tagesnamen', () => {
    const t = '2026-12-14';
    expect(relativeDayLabel('2026-12-14', t)).toBe('Heute');
    expect(relativeDayLabel('2026-12-15', t)).toBe('Morgen');
    expect(relativeDayLabel('2026-12-13', t)).toBe('Gestern');
    expect(relativeDayLabel('2026-12-12', t)).toBe('Vorgestern');
    expect(relativeDayLabel('2026-12-10', t)).toBe('Do 10.12.');
    expect(relativeDayLabel('2026-12-10', t, true)).toBe('Donnerstag 10.12.');
    expect(timeOf('2026-12-14T07:00')).toBe('07:00');
  });
});
