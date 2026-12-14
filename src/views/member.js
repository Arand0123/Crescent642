import { categoryOf, duesFor, newestFirst, shareOf, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, firstName, money, pct } from '../lib/format.js';
import { categoryRows, chips, expenseMeta, figure, gauge, upcoming } from './components.js';

/** What one brother sees: his dues, his share of every expense, where it went. */
export function memberView(state) {
  const { settings, me, expenses, pool } = state.data;
  const dues = duesFor(settings, me.class);
  const share = (c) => shareOf(c, dues, pool);
  const mine = totalsByCategory(expenses, share);
  const spent = Object.values(mine).reduce((a, b) => a + b, 0);
  const list = newestFirst(expenses);
  const shown = list.filter((e) => state.filter === 'all' || categoryOf(e.category).key === state.filter);

  return `
    <div class="hello">
      <h2>Hey ${esc(firstName(me.name))}</h2>
      <span class="pill ${me.paid ? 'ok' : 'due'}">${me.paid ? 'Dues paid' : 'Dues outstanding'}</span>
    </div>

    <section class="card hero">
      <div>${gauge(mine, dues, 'left of your dues')}</div>
      <div class="figs">
        ${figure(`${esc(me.class)} dues`, money(dues))}
        ${figure('Your share spent', money(spent))}
        ${figure('Left', money(dues - spent), dues - spent < 0 ? ' class="neg"' : '')}
        <p class="hint">Every expense is split by dues, so each brother has used the same
        <strong>${pct(dues ? (spent / dues) * 100 : 0)}</strong> of his dues.</p>
      </div>
    </section>

    <div class="cols">
      <section class="card">
        <h3>Chapter budget</h3>
        ${categoryRows(totalsByCategory(expenses), settings.budget, pool, { totals: mine, dues })}
      </section>
      <section class="card">
        <h3>Where your dues went</h3>
        ${list.length ? chips(state.filter, list) + `<ul class="list">${shown
          .map((e) => {
            const c = categoryOf(e.category), cost = toCents(e.cost);
            return `<li><span class="sw" style="background:${c.color}"></span>
              <div class="grow">${esc(e.name)}${upcoming(e)}${expenseMeta(e, ` · ${money(cost, true)} total`)}</div>
              <b>${money(share(cost))}</b></li>`;
          })
          .join('')}</ul>` : `<p class="empty">Nothing spent yet this term.</p>`}
      </section>
    </div>`;
}
