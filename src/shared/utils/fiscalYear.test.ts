import {
  formatFyKey,
  formatFyLabel,
  getFiscalMonthsForYear,
  getFiscalStartYear,
  isDateInFiscalScope,
  isDatePriorToFiscalScope,
  parseFyKey,
  type FiscalScope,
} from './fiscalYear';

describe('getFiscalStartYear', () => {
  it('treats April–December as the current calendar year', () => {
    expect(getFiscalStartYear(new Date(2026, 3, 1))).toBe(2026);
    expect(getFiscalStartYear(new Date(2026, 11, 31))).toBe(2026);
  });

  it('treats January–March as the previous fiscal year', () => {
    expect(getFiscalStartYear(new Date(2027, 0, 1))).toBe(2026);
    expect(getFiscalStartYear(new Date(2027, 2, 31))).toBe(2026);
  });
});

describe('FY key formatting', () => {
  it('formats and parses keys round-trip', () => {
    expect(formatFyKey(2026)).toBe('2026-27');
    expect(formatFyKey(2099)).toBe('2099-00');
    expect(formatFyLabel(2026)).toBe('FY 2026–27');
    expect(parseFyKey('2026-27')).toBe(2026);
    expect(parseFyKey('FY 2025–26')).toBe(2025);
  });

  it('falls back to the current FY for invalid input', () => {
    expect(parseFyKey('garbage')).toBe(getFiscalStartYear());
    expect(parseFyKey(null)).toBe(getFiscalStartYear());
  });
});

describe('getFiscalMonthsForYear', () => {
  it('returns Apr→Mar in order, spanning two calendar years', () => {
    const months = getFiscalMonthsForYear(2026);
    expect(months).toHaveLength(12);
    expect(months[0].key).toBe('2026-04');
    expect(months[11].key).toBe('2027-03');
    expect(months.map(m => m.fiscalIndex)).toEqual([...Array(12).keys()]);
  });

  it('handles leap-year February', () => {
    expect(getFiscalMonthsForYear(2027).find(m => m.monthNumber === 2)?.endDate).toBe('2028-02-29');
    expect(getFiscalMonthsForYear(2026).find(m => m.monthNumber === 2)?.endDate).toBe('2027-02-28');
  });
});

describe('fiscal scope date checks', () => {
  const scope = { startDate: '2026-04-01', endDate: '2027-03-31' } as FiscalScope;

  it('includes boundary dates', () => {
    expect(isDateInFiscalScope('2026-04-01', scope)).toBe(true);
    expect(isDateInFiscalScope('2027-03-31', scope)).toBe(true);
    expect(isDateInFiscalScope('2027-04-01', scope)).toBe(false);
    expect(isDateInFiscalScope('', scope)).toBe(false);
  });

  it('detects dates before the scope', () => {
    expect(isDatePriorToFiscalScope('2026-03-31', scope)).toBe(true);
    expect(isDatePriorToFiscalScope('2026-04-01', scope)).toBe(false);
  });
});
