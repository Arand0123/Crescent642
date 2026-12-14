import { CATEGORIES, categoryOf, sum } from '../lib/ledger.js';
import { esc, money, pct, todayISO } from '../lib/format.js';

/**
 * One full-width bar: where the money went, by category, with what's left as
 * the empty track. `active` highlights a category filter.
 */
export function spendBar(totals, base, active = 'all') {
  const used = sum(totals);
  const scale = Math.max(base, used) || 1;
  const segs = CATEGORIES.filter((c) => totals[c.key] > 0)
    .map((c) => {
      const dim = active !== 'all' && active !== c.key ? ' dim' : '';
      return `<button class="chunk${dim}" data-filter="${esc(c.key)}" style="width:${(totals[c.key] / scale) * 100}%;background:${c.color}" title="${esc(c.label)}: ${money(totals[c.key])}" aria-label="${esc(c.label)}: ${money(totals[c.key])}"></button>`;
    })
    .join('');
  return `<div class="spend" role="group" aria-label="Spending by category">${segs}</div>`;
}

/** Legend under the bar: each category with its amount and share of the base. Clickable filters. */
export function legend(totals, base, active = 'all', whole = false) {
  const items = CATEGORIES.filter((c) => totals[c.key] > 0);
  if (!items.length) return '';
  return `<div class="legend">${items
    .map((c) => `<button data-filter="${esc(c.key)}" aria-pressed="${active === c.key}">
      <span class="sw" style="background:${c.color}"></span>
      <span class="l-name">${esc(c.label)}</span>
      <b>${money(totals[c.key], whole)}</b>
      <small>${pct(base ? (totals[c.key] / base) * 100 : 0)}</small>
    </button>`)
    .join('')}${active !== 'all' ? '<button class="clear" data-filter="all">Show all</button>' : ''}</div>`;
}

/**
 * The events feed, grouped by month.
 * row(e) returns { amount, sub, bar, tail } for the right-hand side of each event.
 */
export function feed(list, row, monthTotal) {
  if (!list.length) return '';
  const groups = [];
  for (const e of list) {
    const key = String(e.spent_on).slice(0, 7);
    if (!groups.length || groups.at(-1).key !== key) groups.push({ key, items: [] });
    groups.at(-1).items.push(e);
  }
  const today = todayISO();
  return groups
    .map((g) => {
      const d = new Date(g.key + '-01T12:00:00');
      const label = isNaN(d) ? g.key : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      return `<section class="month">
        <h4><span>${label}</span>${monthTotal ? `<b>${monthTotal(g.items)}</b>` : ''}</h4>
        <ul class="events">${g.items
          .map((e) => {
            const c = categoryOf(e.category);
            const r = row(e);
            const day = new Date(e.spent_on + 'T12:00:00');
            return `<li>
              <div class="date"><b>${isNaN(day) ? '' : day.getDate()}</b><span>${isNaN(day) ? '' : day.toLocaleDateString('en-US', { weekday: 'short' })}</span></div>
              <div class="ev">
                <div class="ev-name">${esc(e.name)}${e.spent_on > today ? '<span class="tag">Upcoming</span>' : ''}</div>
                <div class="ev-cat"><span class="sw" style="background:${c.color}"></span>${esc(c.label)}${r.meta ? ` · ${r.meta}` : ''}</div>
                ${r.bar != null ? `<div class="ev-bar"><div style="width:${Math.max(r.bar, 1.5)}%;background:${c.color}"></div></div>` : ''}
              </div>
              <div class="amt"><b>${r.amount}</b>${r.sub ? `<small>${r.sub}</small>` : ''}</div>
              ${r.tail || ''}
            </li>`;
          })
          .join('')}</ul>
      </section>`;
    })
    .join('');
}

/** Per-category rows: a headline amount plus the chapter budget bar. */
export function categoryList(chapterTotals, budget, { mine, active = 'all' } = {}) {
  const cap = (k) => Math.round((Number(budget?.[k]) || 0) * 100);
  const shown = CATEGORIES.filter((c) => chapterTotals[c.key] || cap(c.key));
  if (!shown.length) return `<p class="empty">No budget set yet.</p>`;
  return `<ul class="cats">${shown
    .map((c) => {
      const b = cap(c.key), s = chapterTotals[c.key] || 0, over = b && s > b;
      const w = b ? Math.min((s / b) * 100, 100) : s ? 100 : 0;
      const status = b ? (over ? `<span class="neg">${money(s - b, true)} over</span>` : `${money(b - s, true)} left`) : 'no budget';
      const head = mine ? money(mine[c.key] || 0) : money(s, true);
      return `<li><button data-filter="${esc(c.key)}" aria-pressed="${active === c.key}">
        <div class="cat-h"><span class="sw" style="background:${c.color}"></span>${esc(c.label)}<b>${head}</b></div>
        <div class="bar"><div style="width:${w}%;background:${over ? 'var(--bad)' : c.color}"></div></div>
        <div class="cat-s">Chapter ${money(s, true)} of ${b ? money(b, true) : '—'} · ${status}</div>
      </button></li>`;
    })
    .join('')}</ul>`;
}

export const figure = (label, value, extra = '') =>
  `<div class="fig"><span>${label}</span><b${extra}>${value}</b></div>`;
