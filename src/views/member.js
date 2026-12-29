import { categoryOf, duesFor, newestFirst, shareOf, sum, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, money, pct } from '../lib/format.js';
import { byMonth, catBar, catLine, catList, dateCell, filterNote, moneyKey, scheduled } from './components.js';

/**
 * A brother's statement: whether he's paid, what's left of his dues, how his
 * share is figured, where it went, and every expense with the balance after it.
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
      <span class="num strong out">−${money(share(e))}<small class="sm-only in ${balance.get(e.id) < 0 ? 'neg' : ''}">${money(balance.get(e.id))} left</small></span>
      <span class="num bal in hide-sm ${balance.get(e.id) < 0 ? 'neg' : ''}">${money(balance.get(e.id))}</span>
    </div>`, (items) => `−${money(items.reduce((a, e) => a + share(e), 0))}`);

  // Paid status, plus anything still owed from earlier terms.
  const past = toCents(me.past_balance);
  const pastFor = me.past_note ? ` (${esc(me.past_note)})` : '';
  const notice = me.paid && !past
    ? `<div class="notice ok"><span class="notice-icon">✓</span><p><b>Your dues are paid.</b> Thanks. Everything below is what they're covering.</p></div>`
    : me.paid
      ? `<div class="notice due"><span class="notice-icon">!</span><p><b>This term's dues are paid, but you still owe ${money(past)} from before${pastFor}.</b> Pay the treasurer; this clears as soon as it's marked.</p></div>`
      : past
        ? `<div class="notice due"><span class="notice-icon">!</span><p><b>You owe ${money(dues + past)}:</b> this term's ${money(dues)} dues plus <b>${money(past)} from before</b>${pastFor}. Pay the treasurer; this updates as soon as it's marked.</p></div>`
        : `<div class="notice due"><span class="notice-icon">!</span><p><b>Your dues aren't marked paid yet.</b> Pay the treasurer ${money(dues)}. This updates as soon as it's marked.</p></div>`;

  return `
    ${notice}
    <section class="me-head">
      <div class="me-balance">
        <p class="kicker"><b>${esc(me.name)}</b> · ${esc(me.class)}${settings.term ? ` · ${esc(settings.term)}` : ''}</p>
        <div class="big ${left < 0 ? 'neg' : ''}">${money(left)}</div>
        <p class="big-cap">${left >= 0 ? 'left of your dues' : 'over your dues'}</p>
        ${catBar(mine, dues, f)}
      </div>
      <div class="me-side">
        <div class="trio">
          <div><span>Your dues</span><b>${money(dues)}</b></div>
          <div><span>Your share so far</span><b class="out">−${money(spent)}</b></div>
          <div><span>Used</span><b>${pct(dues ? (spent / dues) * 100 : 0)}</b></div>
        </div>
      <details class="how"${state.howOpen ? ' open' : ''}>
        <summary>How your share is figured<i class="chev" aria-hidden="true"></i></summary>
        <div class="how-body">
          <p>Every chapter expense is split between the brothers based on how much each one pays in dues. The more you pay in dues, the bigger your share of each expense.</p>
          <p class="muted">Classes pay different dues, so they pay different amounts, but every brother uses up the same share of his own dues.</p>
        </div>
      </details>
      </div>
    </section>

    <div class="me-body">
      <section class="block me-cats">
        <div class="block-h"><h2>Where it went</h2></div>
        <p class="side-note">Each category's budget, what the chapter has spent, and your share. Tap one to see its expenses.</p>
        ${catList(totalsByCategory(expenses), settings.budget, { mine, dues, active: f })}
      </section>

      <section class="block me-statement">
        <div class="block-h"><h2>Statement</h2>${filterNote(f) || moneyKey('Left of your dues')}</div>
        <div class="table txs mine">
          <div class="th"><span>Date</span><span>Expense</span><span class="num">Your share</span><span class="num hide-sm">Balance</span></div>
          ${rows || `<p class="empty">${f === 'all' ? 'Nothing spent yet this term. Expenses show up here as the treasurer logs them.' : 'Nothing in this category yet.'}</p>`}
          ${f === 'all' ? `<div class="tr tx opening"><span class="date"></span><span class="desc">Term dues<small>${esc(settings.term || '')} · ${esc(me.class)}</small></span><span class="num strong in">${money(dues)}<small class="sm-only">starting balance</small></span><span class="num bal in hide-sm">${money(dues)}</span></div>` : ''}
        </div>
      </section>
    </div>`;
}
