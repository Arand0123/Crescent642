// Pure money math. Everything is done in whole cents to avoid float drift.

export const CLASSES = ['Senior', 'Junior', 'Sophomore', 'Freshman'];

export const CATEGORIES = [
  { key: 'Housing', label: 'Housing fees (805)', color: 'var(--c-housing)' },
  { key: 'Social', label: 'Social', color: 'var(--c-social)' },
  { key: 'Rush', label: 'Rush', color: 'var(--c-rush)' },
  { key: 'Brotherhood', label: 'Brotherhood', color: 'var(--c-brotherhood)' },
  { key: 'Mardi Gras', label: 'Mardi Gras', color: 'var(--c-mardigras)' },
  { key: 'Float', label: 'Float', color: 'var(--c-float)' },
  { key: 'Senior Week', label: 'Senior Week', color: 'var(--c-seniorweek)' },
  { key: 'Misc', label: 'Misc', color: 'var(--c-misc)' },
];

const MISC = CATEGORIES.find((c) => c.key === 'Misc');
/** Anything unrecognised counts as Misc (looked up by key, not position). */
export const categoryOf = (key) => CATEGORIES.find((c) => c.key === key) || MISC;

export const toCents = (dollars) => Math.round((Number(dollars) || 0) * 100);

export const plural = (cls) => (cls === 'Freshman' ? 'Freshmen' : cls + 's');

/** Dues for one class, in cents. */
export const duesFor = (settings, cls) => toCents(settings?.dues?.[cls]);

/** Total dues of a roster, in cents. */
export const poolOf = (settings, members) =>
  members.reduce((sum, m) => sum + duesFor(settings, m.class), 0);

/**
 * A brother's share of an expense, in cents.
 * Every split is cost x (my dues / total dues), so each brother pays the
 * same percentage of his own dues.
 */
export const shareOf = (costCents, myDuesCents, poolCents) =>
  poolCents > 0 ? Math.round((costCents * myDuesCents) / poolCents) : 0;

/** Spending per category, in cents. Pass a share function to get one brother's view. */
export function totalsByCategory(expenses, share = (c) => c) {
  const out = {};
  for (const e of expenses) {
    const k = categoryOf(e.category).key;
    out[k] = (out[k] || 0) + share(toCents(e.cost));
  }
  return out;
}

export const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

/** Newest first; ties broken by when they were logged. */
export const newestFirst = (expenses) =>
  expenses
    .slice()
    .sort((a, b) =>
      a.spent_on === b.spent_on
        ? String(b.created_at || '').localeCompare(String(a.created_at || ''))
        : a.spent_on < b.spent_on ? 1 : -1,
    );

/** Dues collected vs outstanding, in cents. */
export function collection(settings, members) {
  let paid = 0, owed = 0, paidCount = 0;
  for (const m of members) {
    const d = duesFor(settings, m.class);
    if (m.paid) { paid += d; paidCount++; } else owed += d;
  }
  return { paid, owed, paidCount, total: paid + owed };
}

/**
 * Freshmen the treasurer expects this term but who aren't on the roster yet.
 * Used for budget planning only; brothers' shares use the real roster.
 */
export function expectedFreshmen(settings, members) {
  const want = Math.max(0, Math.floor(Number(settings?.expected_freshmen) || 0));
  const have = members.filter((m) => m.class === 'Freshman').length;
  const extra = Math.max(0, want - have);
  return { want, have, extra, dues: extra * duesFor(settings, 'Freshman') };
}

/** Money a brother still owes from earlier terms, in cents. */
export const pastOwed = (m) => toCents(m?.past_balance);

/** Past balances across the roster, in cents, and how many brothers owe one. */
export function pastBalances(members) {
  const owing = members.filter((m) => pastOwed(m) > 0);
  return { total: owing.reduce((a, m) => a + pastOwed(m), 0), count: owing.length };
}
