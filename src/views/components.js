import { CATEGORIES, categoryOf, sum, toCents } from '../lib/ledger.js';
import { esc, money, pct, todayISO } from '../lib/format.js';

/**
 * The mark: a ledger page. Three line items with an amount column, closed by
 * the double rule bookkeepers draw under a total. Same drawing as the favicon.
 */
export const logoMark = (cls = '') => `<svg class="logo ${cls}" viewBox="0 0 32 32" aria-hidden="true">
  <rect width="32" height="32" rx="6" fill="var(--emerald)"/>
  <g fill="#fff"><rect x="7" y="7.5" width="11" height="2.4"/><rect x="21" y="7.5" width="4" height="2.4"/>
  <rect x="7" y="12.5" width="9" height="2.4"/><rect x="21" y="12.5" width="4" height="2.4"/>
  <rect x="7" y="17.5" width="12" height="2.4"/><rect x="21" y="17.5" width="4" height="2.4"/></g>
  <g fill="var(--scarlet-on-green)"><rect x="7" y="22.6" width="18" height="1.6"/><rect x="7" y="25.4" width="18" height="1.6"/></g>
</svg>`;

/** Paid / not paid, as a plain status line. */
export const paidStatus = (paid) =>
  paid ? '<span class="status ok">✓ Dues paid</span>' : '<span class="status due">Dues not paid</span>';

/** One bar: where the money went, by category; the empty track is what's left. Segments filter. */
export function catBar(totals, base, active = 'all') {
  const used = sum(totals);
  const scale = Math.max(base, used) || 1;
  const segs = CATEGORIES.filter((c) => totals[c.key] > 0)
    .map((c) => `<button class="seg${active !== 'all' && active !== c.key ? ' dim' : ''}" data-filter="${esc(c.key)}"
      style="width:${(totals[c.key] / scale) * 100}%;background:${c.color}" title="${esc(c.label)}: ${money(totals[c.key])}" aria-label="Show ${esc(c.label)}"></button>`)
    .join('');
  return `<div class="catbar" role="group" aria-label="Spending by category">${segs}</div>
    <div class="catbar-ends"><span>${money(used, true)} spent</span><span>${money(base, true)}</span></div>`;
}

/**
 * Statement summary: label/amount lines; the line with total:true gets the
 * accountant's rule above and double rule below.
 */
export function summary(lines, note = '') {
  return `<dl class="summary">${lines
    .map((l) => `<div class="${l.total ? 'total' : ''}"><dt>${l.label}</dt><dd class="${l.cls || ''}">${l.value}</dd></div>`)
    .join('')}</dl>${note ? `<p class="summary-note">${note}</p>` : ''}`;
}

/** Thin progress bar. */
export const meter = (part, whole, color = 'var(--good)') =>
  `<div class="meter"><div style="width:${whole > 0 ? Math.min((part / whole) * 100, 100) : 0}%;background:${color}"></div></div>`;

/**
 * Budget table, one row per category (all seven, always).
 * mine: { totals } adds a brother's own share column.
 */
export function budgetTable(chapter, budget, { pool = 0, mine = null, active = 'all' } = {}) {
  const cap = (k) => toCents(budget?.[k]);
  const head = mine
    ? `<div class="th"><span>Category</span><span class="num">Your share</span><span class="num hide-sm">Chapter spent</span><span class="hide-sm">Of budget</span></div>`
    : `<div class="th"><span>Category</span><span class="num">Budget</span><span class="num">Spent</span><span class="num">Left</span><span class="hide-sm"></span></div>`;
  const rows = CATEGORIES.map((c) => {
    const b = cap(c.key), s = chapter[c.key] || 0, over = b > 0 && s > b;
    const bar = b ? meter(s, b, over ? 'var(--bad)' : c.color) : '<span class="muted">no budget</span>';
    const name = `<span class="cat"><i class="sw" style="background:${c.color}"></i>${esc(c.label)}</span>`;
    const cells = mine
      ? `${name}<span class="num strong">${money(mine.totals[c.key] || 0)}</span><span class="num hide-sm">${money(s, true)}</span><span class="hide-sm barcell">${bar}<small>${b ? (over ? `<b class="neg">${money(s - b, true)} over</b>` : `of ${money(b, true)}`) : ''}</small></span>`
      : `${name}<span class="num">${b ? money(b, true) : '—'}</span><span class="num">${money(s, true)}</span><span class="num ${over ? 'neg' : ''}">${b ? (over ? '−' + money(s - b, true) : money(b - s, true)) : '—'}</span><span class="hide-sm barcell">${bar}</span>`;
    return `<button class="tr${active === c.key ? ' on' : ''}" data-filter="${esc(c.key)}" aria-pressed="${active === c.key}">${cells}</button>`;
  }).join('');
  if (mine) return `<div class="table budget mine">${head}${rows}</div>`;

  const totalB = CATEGORIES.reduce((a, c) => a + cap(c.key), 0);
  const totalS = sum(chapter);
  const diff = totalB - pool;
  return `<div class="table budget">${head}${rows}
    <div class="tf"><span>Total budgeted</span><span class="num">${money(totalB, true)}</span><span class="num">${money(totalS, true)}</span><span class="num">${money(totalB - totalS, true)}</span><span class="hide-sm"></span></div>
    </div>
    <p class="plan ${diff > 0 ? 'over' : ''}">${!totalB ? 'No budgets set yet. Add them in Settings.'
      : diff > 0 ? `Budgets are <b>${money(diff, true)} more</b> than the ${money(pool, true)} in dues on the roster.`
      : diff < 0 ? `${money(-diff, true)} of the ${money(pool, true)} in dues isn't assigned to a budget yet.`
      : `Budgets match the ${money(pool, true)} in dues exactly.`}</p>`;
}

/** "Showing Social only · Show all" above a filtered list. */
export const filterNote = (active) =>
  active === 'all' ? '' : `<p class="filter-note">Showing <b>${esc(categoryOf(active).label)}</b> only · <button class="link" data-filter="all">Show all</button></p>`;

/** Date cell: day number over the month. */
export function dateCell(iso) {
  const d = new Date(iso + 'T12:00:00');
  if (isNaN(d)) return `<span class="date">${esc(iso)}</span>`;
  return `<span class="date"><b>${d.getDate()}</b>${d.toLocaleDateString('en-US', { month: 'short' })}</span>`;
}

export const scheduled = (e) => (e.spent_on > todayISO() ? '<span class="tag">Scheduled</span>' : '');

export const catLine = (e, extra = '') => {
  const c = categoryOf(e.category);
  return `<small><i class="sw" style="background:${c.color}"></i>${esc(c.label)}${extra}</small>`;
};

/** Month separator rows for a newest-first list. */
export function byMonth(list, row) {
  let last = '';
  return list.map((e) => {
    const key = String(e.spent_on).slice(0, 7);
    let head = '';
    if (key !== last) {
      last = key;
      const d = new Date(key + '-01T12:00:00');
      head = `<div class="month">${isNaN(d) ? esc(key) : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>`;
    }
    return head + row(e);
  }).join('');
}

export { pct };
