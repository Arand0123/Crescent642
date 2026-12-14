import { categoryOf, duesFor, newestFirst, shareOf, sum, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, money, pct } from '../lib/format.js';
import { budgetTable, byMonth, catBar, catLine, dateCell, filterNote, paidStatus, scheduled, summary } from './components.js';

/**
 * A brother's statement: his dues, every chapter expense with his share of it,
 * and the balance left after each one.
 */
export function memberView(state) {
  const { settings, me, expenses, pool } = state.data;
  const dues = duesFor(settings, me.class);
  const share = (e) => shareOf(toCents(e.cost), dues, pool);
  const mine = totalsByCategory(expenses, (c) => shareOf(c, dues, pool));
  const spent = sum(mine);
  const left = dues - spent;
  const f = state.filter;

  // Running balance, oldest first; shown newest first.
  const newest = newestFirst(expenses);
  const balance = new Map();
  newest.slice().reverse().reduce((bal, e) => {
    const next = bal - share(e);
    balance.set(e.id, next);
    return next;
  }, dues);
  const shown = newest.filter((e) => f === 'all' || categoryOf(e.category).key === f);

  const rows = byMonth(shown, (e) => `
    <div class="tr tx">
      ${dateCell(e.spent_on)}
      <span class="desc">${esc(e.name)}${scheduled(e)}${catLine(e, ` · chapter paid ${money(toCents(e.cost), true)}`)}</span>
      <span class="num strong">−${money(share(e))}<small class="sm-only">${money(balance.get(e.id))} left</small></span>
      <span class="num bal hide-sm ${balance.get(e.id) < 0 ? 'neg' : ''}">${money(balance.get(e.id))}</span>
    </div>`);

  return `
    <section class="head">
      <div class="head-main">
        <p class="kicker"><b>${esc(me.name)}</b> · ${esc(me.class)} · ${paidStatus(me.paid)}</p>
        <div class="big ${left < 0 ? 'neg' : ''}">${money(left)}</div>
        <p class="big-cap">${left >= 0 ? `left of your ${money(dues)} dues` : `over your ${money(dues)} dues`}</p>
        ${catBar(mine, dues, f)}
      </div>
      <div class="head-side">
        ${summary([
          { label: `${esc(me.class)} dues`, value: money(dues) },
          { label: `Your share of ${expenses.length} expense${expenses.length === 1 ? '' : 's'}`, value: `−${money(spent)}` },
          { label: 'Balance', value: money(left), cls: left < 0 ? 'neg' : '', total: true },
        ], `Every expense is split by dues, so each brother has used the same <b>${pct(dues ? (spent / dues) * 100 : 0)}</b> of his dues.`)}
      </div>
    </section>

    <section class="block">
      <div class="block-h"><h2>By category</h2><p>Your share, and how the chapter is doing against each budget. Tap one to see its expenses.</p></div>
      ${budgetTable(totalsByCategory(expenses), settings.budget, { pool, mine: { totals: mine }, active: f })}
    </section>

    <section class="block">
      <div class="block-h"><h2>Statement</h2>${filterNote(f)}</div>
      <div class="table txs mine">
        <div class="th"><span>Date</span><span>Expense</span><span class="num">Your share</span><span class="num hide-sm">Balance</span></div>
        ${rows || `<p class="empty">${f === 'all' ? 'Nothing spent yet this term. Expenses show up here as the treasurer logs them.' : 'Nothing in this category yet.'}</p>`}
        ${f === 'all' ? `<div class="tr tx opening"><span class="date"></span><span class="desc">Term dues<small>${esc(settings.term || '')} · ${esc(me.class)}</small></span><span class="num strong">${money(dues)}<small class="sm-only">starting balance</small></span><span class="num bal hide-sm">${money(dues)}</span></div>` : ''}
      </div>
    </section>`;
}
