import { newAdvanceWeeks, weekName } from './takeBack';

it('names the weeks people use most', () => {
  expect(weekName('2026-12-21', '2026-12-26')).toBe('This week');
  expect(weekName('2026-12-28', '2026-12-26')).toBe('Next week');
  expect(weekName('2026-12-14', '2026-12-26')).toBe('Last week');
  expect(weekName('2027-01-04', '2026-12-26')).toMatch(/Jan 4/);
});

it('offers five weeks from the one the advance is given in, over the year end', () => {
  expect(newAdvanceWeeks('2026-12-27')).toEqual(['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']);
});
