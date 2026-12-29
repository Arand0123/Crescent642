import { CATEGORIES, CLASSES, categoryOf, collection, duesFor, expectedFreshmen, newestFirst, pastBalances, pastOwed, plural, shareOf, sum, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, money, pct, todayISO } from '../lib/format.js';
import { budgetTable, byMonth, catBar, catLine, dateCell, filterNote, meter, moneyKey, scheduled, summary } from './components.js';

/** Treasurer: the chapter's statement, budget vs actual, logging, every expense. */
export function ledgerView(state) {
  const { settings, members, expenses, pool } = state.data;
  const totals = totalsByCategory(expenses);
  const spent = sum(totals);
  // Planning counts Freshmen the treasurer expects but hasn't added yet.
  const exp = expectedFreshmen(settings, members);
  const plan = pool + exp.dues;
  const left = plan - spent;
  const col = collection(settings, members);
  const f = state.filter;
  const list = newestFirst(expenses).filter((e) => f === 'all' || categoryOf(e.category).key === f);
  const sr = duesFor(settings, 'Senior'), fr = duesFor(settings, 'Freshman');

  const rows = byMonth(list, (e) => {
    const cost = toCents(e.cost), armed = state.pendingDelete === e.id;
    return `<div class="tr tx">
      ${dateCell(e.spent_on)}
      <span class="desc">${esc(e.name)}${scheduled(e)}${catLine(e, ` · ${pct(pool ? (cost / pool) * 100 : 0)} of dues`)}</span>
      <span class="num hide-sm per">Sr ${money(shareOf(cost, sr, pool))}<br>Fr ${money(shareOf(cost, fr, pool))}</span>
      <span class="num strong out">${money(cost)}</span>
      <button class="icon${armed ? ' armed' : ''}" data-delete="${esc(e.id)}" aria-label="Delete ${esc(e.name)}">${armed ? 'Delete?' : '✕'}</button>
    </div>`;
  }, (items) => money(items.reduce((a, e) => a + toCents(e.cost), 0)));

  return `
    <section class="head">
      <div class="head-main">
        <p class="kicker"><b>Chapter</b> · ${members.length} brothers · ${esc(settings.term || '')}</p>
        <div class="big ${left < 0 ? 'neg' : ''}">${money(Math.abs(left), true)}</div>
        <p class="big-cap">${left >= 0 ? `left of ${money(plan, true)} in chapter dues` : `over the ${money(plan, true)} in chapter dues`}${exp.extra ? `, counting ${exp.extra} expected Freshmen` : ''}</p>
        ${catBar(totals, plan, f)}
      </div>
      <div class="head-side">
        ${summary([
          { label: `Dues on the roster`, value: money(pool) },
          ...(exp.extra ? [{ label: `Expected Freshmen <i class="sum-sub">${exp.extra} more × ${money(duesFor(settings, 'Freshman'), true)}</i>`, value: `+${money(exp.dues)}` }] : []),
          { label: `Spent on ${expenses.length} expense${expenses.length === 1 ? '' : 's'}`, value: `−${money(spent)}`, cls: 'out' },
          { label: 'Left', value: money(left), cls: left < 0 ? 'neg' : 'in', total: true },
        ])}
        <div class="collect">
          <div class="collect-h"><span>Collected</span><b class="in">${money(col.paid, true)}<i> of ${money(col.total, true)}</i></b></div>
          ${meter(col.paid, col.total)}
          <p>${col.paidCount} of ${members.length} paid${col.owed ? ` · <span class="neg">${money(col.owed, true)} to collect</span>` : ''}</p>
          ${(() => { const pb = pastBalances(members); return pb.count ? `<p class="past-line">Plus <b class="neg">${money(pb.total, true)}</b> in past balances from ${pb.count} brother${pb.count === 1 ? '' : 's'}</p>` : ''; })()}
        </div>
      </div>
    </section>

    <div class="pair">
      <section class="block">
        <div class="block-h"><h2>Budget vs actual</h2><p>Tap a category to see its expenses.</p></div>
        ${budgetTable(totals, settings.budget, { pool: plan, expected: exp.extra, active: f })}
      </section>
      <section class="block first-sm">
        <form id="expense-form" class="panel form">
          <h2>Log an expense</h2>
          <label>What was it?<input id="ex-name" data-keep required maxlength="80" placeholder="Spring formal venue" autocomplete="off"></label>
          <div class="row2">
            <label>Category<select id="ex-cat" data-keep>${CATEGORIES.map((c) => `<option value="${esc(c.key)}"${c.key === state.lastCategory ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
            <label>Date<input id="ex-date" data-keep type="date" required value="${todayISO()}"></label>
          </div>
          <label>Total cost<span class="money-in"><span>$</span><input id="ex-cost" data-keep type="number" min="0.01" step="0.01" required inputmode="decimal" placeholder="0.00"></span></label>
          <div id="ex-preview" class="preview">Enter a cost to see what each class pays.</div>
          <button class="btn primary" ${state.busy ? 'disabled' : ''}>Split across ${members.length} brothers</button>
        </form>
      </section>
    </div>

    <section class="block">
      <div class="block-h"><h2>Expenses</h2>${filterNote(f) || moneyKey('Left in budget')}</div>
      <div class="table txs">
        <div class="th"><span>Date</span><span>Expense</span><span class="num hide-sm">Per brother</span><span class="num">Cost</span><span></span></div>
        ${rows || `<p class="empty">${f === 'all' ? 'Nothing logged yet. Add the first expense and every brother\'s statement updates on its own.' : 'Nothing in this category yet.'}</p>`}
      </div>
    </section>`;
}

/** Live preview under the expense form. */
export function expensePreview(state) {
  const el = document.getElementById('ex-preview');
  if (!el) return;
  const { settings, expenses, pool } = state.data;
  const cost = toCents(document.getElementById('ex-cost').value);
  if (!cost || !pool) { el.textContent = 'Enter a cost to see what each class pays.'; return; }
  let html = `<strong>${pct((cost / pool) * 100)}</strong> of everyone's dues<div class="split">${CLASSES.map(
    (c) => `<span>${c}<b>${money(shareOf(cost, duesFor(settings, c), pool))}</b></span>`,
  ).join('')}</div>`;
  const k = document.getElementById('ex-cat').value;
  const cap = toCents(settings.budget?.[k]);
  if (cap) {
    const left = cap - (totalsByCategory(expenses)[k] || 0) - cost;
    html += `<div class="after">${esc(categoryOf(k).label)}: ${left < 0 ? `<span class="neg">over budget by ${money(-left, true)}</span>` : `${money(left, true)} left after this`}</div>`;
  }
  el.innerHTML = html;
}

const ROSTER_FILTERS = {
  all: { label: 'All', test: () => true },
  unpaid: { label: 'Unpaid', test: (m) => !m.paid },
  paid: { label: 'Paid', test: (m) => m.paid },
  noemail: { label: 'No email', test: (m) => !m.email },
  owing: { label: 'Owes past', test: (m) => pastOwed(m) > 0 },
};

/** Small editor for one brother's past balance. */
function balanceEditor(state) {
  const m = state.data.members.find((x) => x.id === state.balanceFor);
  if (!m) return '';
  const owed = pastOwed(m);
  return `<div class="overlay" data-action="bal-cancel">
    <form id="balance-form" class="panel form sheet" role="dialog" aria-modal="true" aria-labelledby="bal-title">
      <h2 id="bal-title">Past balance</h2>
      <p class="hint">What <b>${esc(m.name)}</b> still owes from earlier terms. He sees it on his page until it's paid off.</p>
      <label>Amount owed<span class="money-in"><span>$</span><input id="bal-amount" type="number" min="0" step="0.01" inputmode="decimal" value="${owed ? (owed / 100).toFixed(2) : ''}" placeholder="0.00" autofocus></span></label>
      <label><span>What it's for <span class="opt">optional</span></span><input id="bal-note" maxlength="120" value="${esc(m.past_note || '')}" placeholder="Fall 2026 dues"></label>
      <div class="sheet-actions">
        <button class="btn primary" ${state.busy ? 'disabled' : ''}>Save</button>
        ${owed ? `<button type="button" class="btn" data-action="bal-clear">Paid off</button>` : ''}
        <button type="button" class="btn ghost" data-action="bal-cancel">Cancel</button>
      </div>
    </form>
  </div>`;
}

/** Treasurer: the roster, with paid status. */
export function rosterView(state) {
  const { settings, members, me } = state.data;
  const q = state.search.trim().toLowerCase();
  const col = collection(settings, members);
  const noEmail = members.filter((m) => !m.email).length;
  const pb = pastBalances(members);
  const treasurers = members.filter((m) => m.is_treasurer).length;
  const sorted = members
    .slice()
    .sort((a, b) => CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) || a.name.localeCompare(b.name))
    .filter((m) => !q || m.name.toLowerCase().includes(q) || (m.email || '').includes(q))
    .filter((m) => ROSTER_FILTERS[state.rosterFilter]?.test(m) ?? true);

  const groups = CLASSES.map((cls) => {
    const rows = sorted.filter((m) => m.class === cls);
    if (!rows.length) return '';
    const paid = rows.filter((m) => m.paid).length;
    return `<div class="month">${plural(cls)} <span>${rows.length} · ${money(duesFor(settings, cls), true)} each · ${paid} paid</span></div>` + rows
      .map((m) => {
        const armed = state.pendingRemove === m.id;
        const lastTreasurer = m.is_treasurer && treasurers === 1;
        return `<div class="tr member">
          <button class="paid ${m.paid ? 'on' : ''}" data-paid="${esc(m.id)}" aria-pressed="${!!m.paid}" title="${m.paid ? 'Paid. Click to mark unpaid' : 'Not paid. Click to mark paid'}" aria-label="${esc(m.name)} ${m.paid ? 'has paid' : 'has not paid'}">${m.paid ? '✓' : ''}</button>
          <span class="desc">${esc(m.name)}${m.is_treasurer ? '<span class="tag gold">Treasurer</span>' : ''}${m.id === me.id ? '<span class="tag">You</span>' : ''}${pastOwed(m) ? `<span class="tag owes" title="${esc(m.past_note || 'From an earlier term')}">Owes ${money(pastOwed(m), true)} from before</span>` : ''}
            <small>${m.email ? esc(m.email) : '<span class="noemail">No email yet · can\'t sign in</span>'}</small></span>
          <select data-class="${esc(m.id)}" aria-label="Class for ${esc(m.name)}">${CLASSES.map((c) => `<option${c === m.class ? ' selected' : ''}>${c}</option>`).join('')}</select>
          <details class="more"><summary aria-label="More for ${esc(m.name)}">•••</summary><div class="menu">
            <button data-rename="${esc(m.id)}">Edit name</button>
            <button data-balance="${esc(m.id)}">${pastOwed(m) ? `Past balance (${money(pastOwed(m), true)})` : 'Add a past balance'}</button>
            <button data-email="${esc(m.id)}" ${m.id === me.id ? 'disabled title="You sign in with this email"' : ''}>${m.email ? 'Change email' : 'Add email'}</button>
            <button data-treasurer="${esc(m.id)}" ${lastTreasurer ? 'disabled title="The chapter needs at least one treasurer"' : ''}>${m.is_treasurer ? 'Remove treasurer access' : 'Make treasurer'}</button>
            <button class="danger" data-remove="${esc(m.id)}" ${m.id === me.id ? 'disabled' : ''}>${armed ? 'Click again to remove' : 'Remove from roster'}</button>
          </div></details>
        </div>`;
      })
      .join('');
  }).join('');

  return `
    <section class="head">
      <div class="head-main">
        <p class="kicker"><b>Roster</b> · ${members.length} brothers${noEmail ? ` · ${noEmail} without an email` : ''}${pb.count ? ` · <span class="neg">${pb.count} owe${pb.count === 1 ? 's' : ''} ${money(pb.total, true)} from before</span>` : ''}</p>
        <div class="big">${col.paidCount}<span class="big-of"> of ${members.length} paid</span></div>
        <p class="big-cap">${money(col.paid, true)} collected${col.owed ? ` · <span class="neg">${money(col.owed, true)} to collect</span>` : ''}</p>
        ${meter(col.paid, col.total)}
      </div>
      <div class="head-side">
        <form id="member-form" class="panel form">
          <h2>Add a brother</h2>
          <label>Name<input id="mem-name" data-keep required maxlength="60" placeholder="First Last" autocomplete="off"></label>
          <label><span>Personal email <span class="opt">needed to sign in</span></span><input id="mem-email" data-keep type="email" placeholder="name@gmail.com" autocomplete="off"></label>
          <div class="row2">
            <label>Class<select id="mem-class" data-keep>${CLASSES.map((c) => `<option>${c}</option>`).join('')}</select></label>
            <button class="btn primary" ${state.busy ? 'disabled' : ''}>Add to roster</button>
          </div>
        </form>
      </div>
    </section>

    <section class="block">
      <div class="tools">
        <input id="search" data-keep type="search" placeholder="Search name or email" value="${esc(state.search)}" aria-label="Search roster">
        <div class="seg-ctl" role="group" aria-label="Show">
          ${Object.entries(ROSTER_FILTERS)
            .map(([k, o]) => [k, o, k === 'noemail' ? noEmail : k === 'owing' ? pb.count : null])
            .filter(([, , n]) => n !== 0)
            .map(([k, o, n]) => `<button data-roster="${k}" aria-pressed="${state.rosterFilter === k}">${o.label}${n ? ` <i>${n}</i>` : ''}</button>`).join('')}
        </div>
      </div>
      <div class="table roster">
        <div class="th"><span>Paid</span><span>Brother</span><span>Class</span><span></span></div>
        ${groups || '<p class="empty">No one matches.</p>'}
      </div>
    </section>
    ${state.balanceFor ? balanceEditor(state) : ''}`;
}

/** Treasurer: chapter name, term, dues by class and budget by category. */
export function settingsView(state) {
  const { settings, members } = state.data;
  const count = (c) => members.filter((m) => m.class === c).length;
  return `
    <section class="head slim">
      <div class="head-main">
        <p class="kicker"><b>Settings</b></p>
        <p class="big-cap">Set these at the start of the term. Changing dues or budgets updates every brother's statement straight away.</p>
      </div>
    </section>
    <div class="settings">
      <div class="stack">
        <form id="general-form" class="panel form">
          <h2>Chapter</h2>
          <label>Chapter name<input id="set-chapter" maxlength="60" required value="${esc(settings.chapter)}"></label>
          <label>Term<input id="set-term" maxlength="40" required value="${esc(settings.term)}"></label>
          <button class="btn">Save</button>
        </form>
        <form id="plan-form" class="panel form">
          <h2>Expected Freshmen</h2>
          <p class="hint">How many you expect to join this term. They count toward the chapter's planned dues and budgets until they're on the roster. Brothers' shares aren't affected.</p>
          <label class="line"><span>Expected this term</span><input id="plan-expected" type="number" min="0" max="1000" step="1" inputmode="numeric" value="${esc(settings.expected_freshmen ?? 0)}"></label>
          <p class="plan-sum" id="plan-sum"></p>
          <button class="btn">Save</button>
        </form>
      </div>
      <form id="dues-form" class="panel form">
        <h2>Dues by class</h2>
        ${CLASSES.map((c) => `<label class="line"><span>${plural(c)} <i>${count(c)}</i></span><span class="money-in"><span>$</span><input id="dues-${c}" type="number" min="0" step="1" value="${esc(settings.dues?.[c] ?? 0)}"></span></label>`).join('')}
        <p class="hint">Every split is figured from these, so set them before logging expenses.</p>
        <button class="btn">Save dues</button>
      </form>
      <form id="budget-form" class="panel form">
        <h2>Budget by category</h2>
        ${CATEGORIES.map((c, i) => `<label class="line"><span><span class="ctag" style="--c:${c.color}">${esc(c.label)}</span></span><span class="money-in"><span>$</span><input id="budget-${i}" type="number" min="0" step="1" value="${esc(settings.budget?.[c.key] ?? 0)}"></span></label>`).join('')}
        <p class="hint" id="budget-sum"></p>
        <button class="btn">Save budget</button>
      </form>
    </div>
    ${termsBlock(state)}`;
}

/** Close the current term and keep finished ones to download. */
function termsBlock(state) {
  const { settings, members, archive = [] } = state.data;
  const seniorsLeaving = members.filter((m) => m.class === 'Senior' && !m.is_treasurer).length;
  const seniorTreasurers = members.filter((m) => m.class === 'Senior' && m.is_treasurer).length;
  const armed = state.pendingTerm;
  const stats = (t) => {
    const s = t.snapshot || {};
    const dues = (cls) => toCents(s.dues?.[cls]);
    const pool = (s.members || []).reduce((a, m) => a + dues(m.class), 0);
    const spent = (s.expenses || []).reduce((a, e) => a + toCents(e.cost), 0);
    const paid = (s.members || []).filter((m) => m.paid).length;
    return `${(s.members || []).length} brothers · ${paid} paid · <span class="out">${money(spent, true)} spent</span> of ${money(pool, true)}`;
  };
  const closed = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `
    <section class="block">
      <div class="block-h"><h2>Terms</h2><p>Nothing is lost when a term ends: each one is saved below and can be downloaded.</p></div>
      <div class="pair">
        <form id="term-form" class="panel form${armed ? ' armed' : ''}">
          <h2>Start a new term</h2>
          <p class="hint">This closes <b>${esc(settings.term)}</b>: it saves a copy, clears the expense list and marks everyone unpaid. Dues and budgets carry over; change them above afterwards.</p>
          <label>New term name<input id="nt-name" data-keep required maxlength="40" placeholder="Fall 2027" autocomplete="off"></label>
          <label class="check"><input type="checkbox" id="nt-seniors" data-keep><span>Remove Seniors who graduated<i>${seniorsLeaving} brother${seniorsLeaving === 1 ? '' : 's'}${seniorTreasurers ? ` · treasurers stay on the roster` : ''}${(() => { const owe = members.filter((m) => m.class === 'Senior' && !m.is_treasurer && (pastOwed(m) || !m.paid)).length; return owe ? ` · ${owe} still owe money; it stays in the saved term's download` : ''; })()}</i></span></label>
          <label class="check"><input type="checkbox" id="nt-carry" data-keep><span>Move unpaid dues to past balances<i>${members.filter((m) => !m.paid).length} brothers aren't marked paid for ${esc(settings.term)}. Their dues are added to what they owe, so you don't have to type them in.</i></span></label>
          <label class="check"><input type="checkbox" id="nt-moveup" data-keep><span>Move everyone else up a class<i>Freshman → Sophomore → Junior → Senior. Usually only when fall starts.</i></span></label>
          <button class="btn ${armed ? 'danger' : 'primary'}" ${state.busy ? 'disabled' : ''}>${armed ? `Click again to close ${esc(settings.term)}` : 'Start the new term'}</button>
          ${armed ? '<p class="hint">This can\'t be undone, but the old term stays saved under Past terms.</p>' : ''}
        </form>
        <div>
          <h2 class="sub-h">Past terms</h2>
          <div class="pastterms">
            ${archive.length ? archive.map((t) => `<div class="pt">
              <div><b>${esc(t.term)}</b><small>Closed ${closed(t.closed_at)} · ${stats(t)}</small></div>
              <button class="btn small" data-download="${esc(t.id)}">Download</button>
            </div>`).join('') : '<p class="empty">No finished terms yet. They appear here once you start a new term.</p>'}
            <div class="pt current">
              <div><b>${esc(settings.term)}</b><small>Current term · download a backup any time</small></div>
              <button class="btn small" data-download="current">Download</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}
