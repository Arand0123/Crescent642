import { CATEGORIES, CLASSES, categoryOf, collection, duesFor, newestFirst, plural, shareOf, toCents, totalsByCategory } from '../lib/ledger.js';
import { esc, money, pct, todayISO } from '../lib/format.js';
import { categoryRows, chips, expenseMeta, figure, gauge, upcoming } from './components.js';

/** Treasurer: chapter-wide meter, log an expense, full history. */
export function ledgerView(state) {
  const { settings, members, expenses, pool } = state.data;
  const totals = totalsByCategory(expenses);
  const spent = Object.values(totals).reduce((a, b) => a + b, 0);
  const col = collection(settings, members);
  const list = newestFirst(expenses);
  const shown = list.filter((e) => state.filter === 'all' || categoryOf(e.category).key === state.filter);
  const sr = duesFor(settings, 'Senior'), fr = duesFor(settings, 'Freshman');

  return `
    <section class="card hero">
      <div>${gauge(totals, pool, 'left in the chapter budget')}</div>
      <div class="figs">
        ${figure(`Total dues · ${members.length} brothers`, money(pool))}
        ${figure('Spent', money(spent))}
        ${figure('Collected', `${money(col.paid, true)}<i> of ${money(col.total, true)}</i>`)}
        <div class="bar thick" title="${col.paidCount} of ${members.length} paid"><div style="width:${col.total ? (col.paid / col.total) * 100 : 0}%;background:var(--good)"></div></div>
        <p class="hint">${col.paidCount} of ${members.length} paid · ${money(col.owed, true)} outstanding</p>
      </div>
    </section>

    <div class="cols">
      <section class="card">
        <form id="expense-form" class="form">
          <h3>Log an expense</h3>
          <label>What was it?<input id="ex-name" data-keep required maxlength="80" placeholder="Spring formal venue" autocomplete="off"></label>
          <div class="row2">
            <label>Category<select id="ex-cat" data-keep>${CATEGORIES.map((c) => `<option value="${esc(c.key)}"${c.key === state.lastCategory ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
            <label>Date<input id="ex-date" data-keep type="date" required value="${todayISO()}"></label>
          </div>
          <label>Total cost<span class="money-in"><span>$</span><input id="ex-cost" data-keep type="number" min="0.01" step="0.01" required inputmode="decimal" placeholder="0.00"></span></label>
          <div id="ex-preview" class="preview">Enter a cost to see what each class pays.</div>
          <button class="btn primary" ${state.busy ? 'disabled' : ''}>Add and split across ${members.length} brothers</button>
        </form>
      </section>
      <section class="card">
        <h3>Budget by category</h3>
        ${categoryRows(totals, settings.budget, pool)}
      </section>
    </div>

    <section class="card gap">
      <h3>History <span class="count">${list.length}</span></h3>
      ${list.length ? chips(state.filter, list) + `<ul class="list">${shown
        .map((e) => {
          const c = categoryOf(e.category), cost = toCents(e.cost), armed = state.pendingDelete === e.id;
          return `<li><span class="sw" style="background:${c.color}"></span>
            <div class="grow">${esc(e.name)}${upcoming(e)}${expenseMeta(e, ` · ${pct(pool ? (cost / pool) * 100 : 0)} of dues · Sr ${money(shareOf(cost, sr, pool))}, Fr ${money(shareOf(cost, fr, pool))}`)}</div>
            <b>${money(cost)}</b>
            <button class="icon${armed ? ' armed' : ''}" data-delete="${esc(e.id)}" aria-label="Delete ${esc(e.name)}">${armed ? 'Delete?' : '✕'}</button></li>`;
        })
        .join('')}</ul>` : `<p class="empty">Nothing logged yet.</p>`}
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

/** Treasurer: the roster, with paid status. */
export function rosterView(state) {
  const { settings, members, me } = state.data;
  const q = state.search.trim().toLowerCase();
  const col = collection(settings, members);
  const sorted = members
    .slice()
    .sort((a, b) => CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) || a.name.localeCompare(b.name))
    .filter((m) => !q || m.name.toLowerCase().includes(q) || m.email.includes(q))
    .filter((m) => state.rosterFilter === 'all' || (state.rosterFilter === 'unpaid' ? !m.paid : m.paid));
  const treasurers = members.filter((m) => m.is_treasurer).length;

  const groups = CLASSES.map((cls) => {
    const rows = sorted.filter((m) => m.class === cls);
    if (!rows.length) return '';
    return `<li class="group">${plural(cls)} <span>${rows.length} · ${money(duesFor(settings, cls), true)} each</span></li>` + rows
      .map((m) => {
        const armed = state.pendingRemove === m.id;
        const lastTreasurer = m.is_treasurer && treasurers === 1;
        return `<li class="member">
          <button class="paid ${m.paid ? 'on' : ''}" data-paid="${esc(m.id)}" aria-pressed="${!!m.paid}" title="${m.paid ? 'Paid. Click to mark unpaid' : 'Not paid. Click to mark paid'}">${m.paid ? '✓' : ''}</button>
          <div class="grow">${esc(m.name)}${m.is_treasurer ? '<span class="tag gold">Treasurer</span>' : ''}${m.id === me.id ? '<span class="tag">You</span>' : ''}<small>${esc(m.email)}</small></div>
          <select data-class="${esc(m.id)}" aria-label="Class for ${esc(m.name)}">${CLASSES.map((c) => `<option${c === m.class ? ' selected' : ''}>${c}</option>`).join('')}</select>
          <details class="more"><summary aria-label="More for ${esc(m.name)}">•••</summary><div class="menu">
            <button data-treasurer="${esc(m.id)}" ${lastTreasurer ? 'disabled title="The chapter needs at least one treasurer"' : ''}>${m.is_treasurer ? 'Remove treasurer access' : 'Make treasurer'}</button>
            <button class="danger" data-remove="${esc(m.id)}" ${m.id === me.id ? 'disabled' : ''}>${armed ? 'Click again to remove' : 'Remove from roster'}</button>
          </div></details>
        </li>`;
      })
      .join('');
  }).join('');

  return `
    <div class="cols roster-top">
      <section class="card">
        <form id="member-form" class="form">
          <h3>Add a brother</h3>
          <label>Name<input id="mem-name" data-keep required maxlength="60" placeholder="First Last" autocomplete="off"></label>
          <label>Email they'll sign in with<input id="mem-email" data-keep type="email" required placeholder="name@school.edu" autocomplete="off"></label>
          <label>Class<select id="mem-class" data-keep>${CLASSES.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <button class="btn primary" ${state.busy ? 'disabled' : ''}>Add to roster</button>
        </form>
      </section>
      <section class="card">
        <h3>Dues collection</h3>
        <div class="figs">
          ${figure('Collected', money(col.paid))}
          ${figure('Outstanding', money(col.owed), col.owed ? ' class="neg"' : '')}
          ${figure('Brothers paid', `${col.paidCount}<i> of ${members.length}</i>`)}
        </div>
        <div class="bar thick"><div style="width:${col.total ? (col.paid / col.total) * 100 : 0}%;background:var(--good)"></div></div>
      </section>
    </div>

    <section class="card gap">
      <div class="roster-h">
        <h3>Roster <span class="count">${members.length}</span></h3>
        <input id="search" data-keep type="search" placeholder="Search name or email" value="${esc(state.search)}" aria-label="Search roster">
        <div class="seg" role="group" aria-label="Show">
          ${['all', 'unpaid', 'paid'].map((f) => `<button data-roster="${f}" aria-pressed="${state.rosterFilter === f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}
        </div>
      </div>
      <ul class="list roster">${groups || '<li class="empty">No one matches.</li>'}</ul>
    </section>`;
}

/** Treasurer: chapter name, term, dues by class and budget by category. */
export function settingsView(state) {
  const { settings, members } = state.data;
  const count = (c) => members.filter((m) => m.class === c).length;
  return `
    <div class="cols even">
      <section class="card">
        <form id="general-form" class="form">
          <h3>Chapter</h3>
          <label>Chapter name<input id="set-chapter" maxlength="60" required value="${esc(settings.chapter)}"></label>
          <label>Term<input id="set-term" maxlength="40" required value="${esc(settings.term)}"></label>
          <button class="btn">Save</button>
        </form>
        <form id="dues-form" class="form gap">
          <h3>Dues by class</h3>
          ${CLASSES.map((c) => `<label class="line"><span>${plural(c)} <i>${count(c)}</i></span><span class="money-in"><span>$</span><input id="dues-${c}" type="number" min="0" step="1" value="${esc(settings.dues?.[c] ?? 0)}"></span></label>`).join('')}
          <p class="hint">Changing dues re-figures every brother's share, so set these at the start of the term.</p>
          <button class="btn">Save dues</button>
        </form>
      </section>
      <section class="card">
        <form id="budget-form" class="form">
          <h3>Budget by category</h3>
          ${CATEGORIES.map((c, i) => `<label class="line"><span><span class="sw" style="background:${c.color}"></span>${esc(c.label)}</span><span class="money-in"><span>$</span><input id="budget-${i}" type="number" min="0" step="1" value="${esc(settings.budget?.[c.key] ?? 0)}"></span></label>`).join('')}
          <p class="hint" id="budget-sum"></p>
          <button class="btn">Save budget</button>
        </form>
      </section>
    </div>`;
}
