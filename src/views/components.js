import { CATEGORIES, categoryOf, sum, toCents } from '../lib/ledger.js';
import { esc, money, pct, todayISO } from '../lib/format.js';

/** The mark: a crescent moon on an emerald tile. Same drawing as the favicon. */
export const logoMark = (cls = '') => `<svg class="logo ${cls}" viewBox="0 0 32 32" aria-hidden="true">
  <rect class="logo-bg" width="32" height="32" rx="7"/>
  <path class="logo-moon" transform="translate(0.8 -0.3)" d="M14.47 5.61 A10.5 10.5 0 1 0 25.91 19.47 A9.0 9.0 0 0 1 14.47 5.61Z"/>
</svg>`;

/** One bar: where the money went, by category; the empty track is what's left. Segments filter. */
export function catBar(totals, base, active = 'all') {
  const used = sum(totals);
  const scale = Math.max(base, used) || 1;
  const segs = CATEGORIES.filter((c) => totals[c.key] > 0)
    .map((c) => `<button class="seg${active !== 'all' && active !== c.key ? ' dim' : ''}" data-filter="${esc(c.key)}"
      style="width:${(totals[c.key] / scale) * 100}%;background:${c.color}" title="${esc(c.label)}: ${money(totals[c.key])}" aria-label="Show ${esc(c.label)}"></button>`)
    .join('');
  return `<div class="catbar" role="group" aria-label="Spending by category">${segs}</div>
    <div class="catbar-ends"><span class="out">${money(used, true)} spent</span><span>${money(base, true)} total</span></div>`;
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

/** Treasurer's budget vs actual table, one row per category (every one, always). */
export function budgetTable(chapter, budget, { pool = 0, expected = 0, active = 'all' } = {}) {
  const cap = (k) => toCents(budget?.[k]);
  const head = `<div class="th"><span>Category</span><span class="num">Budget</span><span class="num">Spent</span><span class="num">Left</span><span class="hide-sm"></span></div>`;
  const rows = CATEGORIES.map((c) => {
    const b = cap(c.key), s = chapter[c.key] || 0, over = b > 0 && s > b;
    const bar = b ? meter(s, b, over ? 'var(--bad)' : c.color) : '<span class="muted">no budget</span>';
    const name = `<span class="cat"><i class="sw" style="background:${c.color}"></i>${esc(c.label)}</span>`;
    const cells = `${name}<span class="num">${b ? money(b, true) : '—'}</span><span class="num ${s ? 'out' : ''}">${money(s, true)}</span><span class="num ${over ? 'neg' : b ? 'in' : ''}">${b ? (over ? '−' + money(s - b, true) : money(b - s, true)) : '—'}</span><span class="hide-sm barcell">${bar}</span>`;
    return `<button class="tr${active === c.key ? ' on' : ''}" data-filter="${esc(c.key)}" aria-pressed="${active === c.key}">${cells}</button>`;
  }).join('');
  const totalB = CATEGORIES.reduce((a, c) => a + cap(c.key), 0);
  const totalS = sum(chapter);
  const diff = totalB - pool;
  const where = expected ? `expected dues (roster plus ${expected} Freshmen)` : 'dues on the roster';
  return `<div class="table budget">${head}${rows}
    <div class="tf"><span>Total budgeted</span><span class="num">${money(totalB, true)}</span><span class="num">${money(totalS, true)}</span><span class="num">${money(totalB - totalS, true)}</span><span class="hide-sm"></span></div>
    </div>
    <p class="plan ${diff > 0 ? 'over' : ''}">${!totalB ? 'No budgets set yet. Add them in Settings.'
      : diff > 0 ? `Budgets are <b>${money(diff, true)} more</b> than the ${money(pool, true)} in ${where}.`
      : diff < 0 ? `${money(-diff, true)} of the ${money(pool, true)} in ${where} isn't assigned to a budget yet.`
      : `Budgets match the ${money(pool, true)} in ${where} exactly.`}</p>`;
}

/**
 * Categories for brothers: a budget summary with how the total is divided,
 * then each category's budget in bold and what's been spent. Rows filter the statement.
 */
export function catList(chapter, budget, { active = 'all' } = {}) {
  const cap = (k) => toCents(budget?.[k]);
  const totalBudget = CATEGORIES.reduce((a, c) => a + cap(c.key), 0);
  const totalSpent = sum(chapter);
  const funded = CATEGORIES.filter((c) => cap(c.key) > 0);
  const summary = totalBudget ? `<div class="bsum">
      <div class="bsum-top"><span>Chapter budget</span><b>${money(totalBudget, true)}</b></div>
      <div class="alloc" role="img" aria-label="How the budget is divided">${funded
        .map((c) => `<span style="flex:${cap(c.key)};background:${c.color}" title="${esc(c.label)}: ${money(cap(c.key), true)}"></span>`).join('')}</div>
      <p>Spent ${money(totalSpent, true)} · ${totalSpent > totalBudget ? `<b class="neg">${money(totalSpent - totalBudget, true)} over</b>` : `${money(totalBudget - totalSpent, true)} left`} · ${funded.length} categor${funded.length === 1 ? 'y' : 'ies'}</p>
    </div>` : '';
  return `${summary}<ul class="catlist">${CATEGORIES.map((c) => {
    const b = cap(c.key), s = chapter[c.key] || 0, over = b > 0 && s > b;
    const fill = b ? Math.min((s / b) * 100, 100) : 0;
    const spentLine = b
      ? `Spent ${money(s, true)} · ${over ? `<b class="neg">${money(s - b, true)} over</b>` : `${money(b - s, true)} left`}`
      : (s ? `Spent ${money(s, true)} · no budget` : 'Nothing spent');
    return `<li><button class="catrow${active === c.key ? ' on' : ''}${over ? ' over' : ''}" style="--c:${c.color}" data-filter="${esc(c.key)}" aria-pressed="${active === c.key}">
      <span class="cr-top"><span class="ctag big">${esc(c.label)}</span>
        ${b ? `<b class="cr-budget">${money(b, true)}<small>budget</small></b>` : '<span class="cr-none">No budget</span>'}</span>
      <span class="cbar"><span style="width:${fill}%"></span></span>
      <span class="cr-sub">${spentLine}</span>
    </button></li>`;
  }).join('')}</ul>`;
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

/** A category as a tinted tag in its own colour. */
export const catTag = (key) => {
  const c = categoryOf(key);
  return `<span class="ctag" style="--c:${c.color}">${esc(c.label)}</span>`;
};

export const catLine = (e, extra = '') => `<small>${catTag(e.category)}${extra}</small>`;

/** Key for the colour coding. */
export const moneyKey = (leftLabel = 'Left') =>
  `<p class="key"><span><i class="k out"></i>Money out</span><span><i class="k in"></i>${leftLabel}</span></p>`;

/** Month separator rows for a newest-first list. */
/** Month separator rows for a newest-first list; total(items) adds that month's total on the right. */
export function byMonth(list, row, total) {
  const months = new Map();
  for (const e of list) {
    const key = String(e.spent_on).slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(e);
  }
  return [...months].map(([key, items]) => {
    const d = new Date(key + '-01T12:00:00');
    const name = isNaN(d) ? esc(key) : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return `<div class="month"><span class="m-name">${name}</span>${total ? `<b class="out">${total(items)}</b>` : ''}</div>` + items.map(row).join('');
  }).join('');
}

export { pct };
