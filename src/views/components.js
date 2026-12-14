import { CATEGORIES, categoryOf, sum } from '../lib/ledger.js';
import { esc, money, pct, shortDate, todayISO } from '../lib/format.js';

/** Half-dial budget meter, filled in category colours, with what's left in the middle. */
export function gauge(totals, base, caption) {
  const used = sum(totals);
  const left = base - used;
  const over = left < 0;
  const path = 'M 20 120 A 100 100 0 0 1 220 120';
  let at = 0;
  const arcs = CATEGORIES.filter((c) => totals[c.key] > 0)
    .map((c) => {
      const w = base > 0 ? Math.min((totals[c.key] / base) * 100, 100 - at) : 0;
      const s = `<path class="arc" d="${path}" pathLength="100" stroke="${c.color}" stroke-dasharray="${Math.max(w - 0.6, 0)} 200" stroke-dashoffset="${-at}"><title>${esc(c.label)}: ${money(totals[c.key])}</title></path>`;
      at += w;
      return s;
    })
    .join('');
  const usedPct = base > 0 ? (used / base) * 100 : 0;
  return `
    <div class="gauge">
      <svg viewBox="0 0 240 128" role="img" aria-label="${pct(usedPct)} used, ${money(left)} ${over ? 'over' : 'left'}">
        <path class="track" d="${path}"/>${arcs}
      </svg>
      <div class="g-mid">
        <div class="g-num${over ? ' over' : ''}">${money(Math.abs(left), true)}</div>
        <div class="g-sub">${over ? 'over budget' : esc(caption)}</div>
      </div>
    </div>
    <div class="g-ends"><span>$0</span><span>${pct(usedPct)} used</span><span>${money(base, true)}</span></div>`;
}

export const figure = (label, value, extra = '') =>
  `<div class="fig"><span>${label}</span><b${extra}>${value}</b></div>`;

/** Per-category budget bars. `mine` adds a brother's own share under each bar. */
export function categoryRows(spent, budget, poolCents, mine) {
  const b = (k) => Math.round((Number(budget?.[k]) || 0) * 100);
  const shown = CATEGORIES.filter((c) => spent[c.key] || b(c.key));
  if (!shown.length) return `<p class="empty">No budget set yet.</p>`;
  const budgeted = CATEGORIES.reduce((a, c) => a + b(c.key), 0);
  const rows = shown
    .map((c) => {
      const cap = b(c.key), s = spent[c.key] || 0, over = cap && s > cap;
      const w = cap ? Math.min((s / cap) * 100, 100) : s ? 100 : 0;
      let note = cap ? (over ? `<span class="neg">Over by ${money(s - cap, true)}</span>` : `${money(cap - s, true)} left`) : 'No budget set';
      if (mine && cap && poolCents) note += ` · your share ${money(mine.totals[c.key] || 0)} of ${money(Math.round((cap * mine.dues) / poolCents))}`;
      return `
        <div class="cat">
          <div class="cat-h"><span class="sw" style="background:${c.color}"></span>${esc(c.label)}
            <b>${money(s, true)}<i> / ${cap ? money(cap, true) : '—'}</i></b></div>
          <div class="bar"><div style="width:${w}%;background:${over ? 'var(--bad)' : c.color}"></div></div>
          <div class="cat-s">${note}</div>
        </div>`;
    })
    .join('');
  const diff = poolCents - budgeted;
  const foot = poolCents
    ? `${money(budgeted, true)} budgeted of ${money(poolCents, true)} in dues${
        diff > 0 ? ` · ${money(diff, true)} unassigned` : diff < 0 ? ` · <span class="neg">${money(-diff, true)} over dues</span>` : ''
      }`
    : '';
  return `<div class="cats">${rows}</div>${foot ? `<div class="foot">${foot}</div>` : ''}`;
}

/** Category filter chips for a history list. */
export function chips(active, expenses) {
  const have = CATEGORIES.filter((c) => expenses.some((e) => categoryOf(e.category).key === c.key));
  if (have.length < 2) return '';
  return `<div class="chips" role="group" aria-label="Filter by category">
    <button data-filter="all" aria-pressed="${active === 'all'}">All</button>
    ${have.map((c) => `<button data-filter="${esc(c.key)}" aria-pressed="${active === c.key}"><span class="sw" style="background:${c.color}"></span>${esc(c.label)}</button>`).join('')}
  </div>`;
}

export const upcoming = (e) => (e.spent_on > todayISO() ? '<span class="tag">Upcoming</span>' : '');

export function expenseMeta(e, extra = '') {
  const c = categoryOf(e.category);
  return `<small>${shortDate(e.spent_on)} · ${esc(c.label)}${extra}</small>`;
}
