import { describe, expect, it } from 'vitest';
import { listedYearsUpTo } from './listedYears';

describe('listedYearsUpTo', () => {
  it('lists years with content, latest first, without later years', () => {
    expect(listedYearsUpTo('2026')).toEqual([
      '2026',
      '2025',
      '2024',
      '2022',
      '2021'
    ]);
  });

  it('adds a year once it is the latest', () => {
    expect(listedYearsUpTo('2027')[0]).toBe('2027');
  });
});
