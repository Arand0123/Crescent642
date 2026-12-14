import { categoryOf, duesFor, newestFirst, shareOf, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, firstName, money, pct } from '../lib/format.js';
import { categoryList, feed, legend, spendBar } from './components.js';

/** What one brother sees: every chapter expense, its category, and what it cost him. */
export function memberView(state) {
  const { settings, me, expenses, pool } = state.data;
  const dues = duesFor(settings, me.class);
  const share = (e) => shareOf(toCents(e.cost), dues, pool);
  const mine = totalsByCategory(expenses, (c) => shareOf(c, dues, pool));
  const spent = Object.values(mine).reduce((a, b) => a + b, 0);
  const left = dues - spent;
  const list = newestFirst(expenses);
  const shown = list.filter((e) => state.filter === 'all' || categoryOf(e.category).key === state.filter);
  const biggest = Math.max(1, ...list.map(share));
  const f = state.filter;

  return `
    <section class="summary">
      <p class="eyebrow">Hey ${esc(firstName(me.name))} · ${esc(me.class)} ·
        <span class="pill ${me.paid ? 'ok' : 'due'}">${me.paid ? 'Dues paid' : 'Dues outstanding'}</span></p>
      <h2 class="finding">${left >= 0
        ? `You have <em>${money(left)}</em> left of your ${money(dues, true)} dues`
        : `You're <em class="neg">${money(-left)}</em> over your ${money(dues, true)} dues`}</h2>
      <p class="lede">${list.length} chapter expense${list.length === 1 ? '' : 's'} so far have used <b>${pct(dues ? (spent / dues) * 100 : 0)}</b> of your dues.
        <span class="more-sm">Every expense is split by dues, so each brother has used the same share.</span></p>
      ${spendBar(mine, dues, f)}
      <div class="ends"><span>${money(spent)} spent</span><span>${money(dues, true)}</span></div>
      ${legend(mine, dues, f)}
    </section>

    <div class="split-view">
      <section class="feed">
        <div class="feed-h"><h3>${f === 'all' ? 'Every expense' : esc(categoryOf(f).label)}</h3><span>Your share</span></div>
        ${list.length
          ? feed(shown, (e) => {
              const s = share(e);
              return { amount: money(s), sub: `${pct(dues ? (s / dues) * 100 : 0)} of your dues`, meta: `${money(toCents(e.cost), true)} total`, bar: (s / biggest) * 100 };
            }, (items) => money(items.reduce((a, e) => a + share(e), 0)))
          : `<p class="empty">Nothing spent yet this term. Expenses show up here as the treasurer logs them.</p>`}
      </section>
      <aside class="side">
        <h3>By category</h3>
        <p class="side-note">Your share, and how the chapter is tracking against each budget.</p>
        ${categoryList(totalsByCategory(expenses), settings.budget, { mine, active: f })}
      </aside>
    </div>`;
}
