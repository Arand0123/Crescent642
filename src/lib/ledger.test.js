import { describe, it, expect } from 'vitest';
import { shareOf, poolOf, totalsByCategory, collection, newestFirst, toCents, expectedFreshmen } from './ledger.js';
import { money } from './format.js';

const settings = { dues: { Senior: 1500, Junior: 1350, Sophomore: 1200, Freshman: 1000 } };
const members = [
  { class: 'Senior', paid: true },
  { class: 'Junior', paid: false },
  { class: 'Freshman', paid: true },
];

describe('ledger math', () => {
  it('sums the dues pool in cents', () => {
    expect(poolOf(settings, members)).toBe(385000);
  });

  it('splits by share of dues', () => {
    // $385 expense on a $3,850 pool is 10% of everyone's dues.
    expect(shareOf(38500, 150000, 385000)).toBe(15000);
    expect(shareOf(38500, 100000, 385000)).toBe(10000);
    expect(shareOf(100, 0, 0)).toBe(0);
  });

  it('converts dollars without float drift', () => {
    expect(toCents('10.10')).toBe(1010);
    expect(toCents(0.29)).toBe(29);
  });

  it('totals by category and maps unknowns to Misc', () => {
    const t = totalsByCategory([
      { cost: 10, category: 'Rush' },
      { cost: 5.5, category: 'Rush' },
      { cost: 2, category: 'Nope' },
    ]);
    expect(t).toEqual({ Rush: 1550, Misc: 200 });
  });

  it('tracks collected vs outstanding', () => {
    expect(collection(settings, members)).toEqual({ paid: 250000, owed: 135000, paidCount: 2, total: 385000 });
  });

  it('sorts newest first', () => {
    const s = newestFirst([{ spent_on: '2026-01-02' }, { spent_on: '2026-03-01' }, { spent_on: '2026-02-01' }]);
    expect(s.map((e) => e.spent_on)).toEqual(['2026-03-01', '2026-02-01', '2026-01-02']);
  });

  it('formats money', () => {
    expect(money(123456)).toBe('$1,234.56');
    expect(money(-5000, true)).toBe('−$50');
  });

  it('counts expected Freshmen only until they are on the roster', () => {
    const st = { dues: { Freshman: 2200 }, expected_freshmen: 20 };
    expect(expectedFreshmen(st, members)).toEqual({ want: 20, have: 1, extra: 19, dues: 19 * 220000 });
    const many = Array.from({ length: 25 }, () => ({ class: 'Freshman' }));
    expect(expectedFreshmen(st, many).extra).toBe(0); // more joined than expected
    expect(expectedFreshmen({ dues: {} }, members)).toEqual({ want: 0, have: 1, extra: 0, dues: 0 });
  });
});
