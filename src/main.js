import '@fontsource-variable/archivo/standard.css';
import './styles.css';

import { CATEGORIES, CLASSES, expectedFreshmen, toCents } from './lib/ledger.js';
import { esc, money } from './lib/format.js';
import { download, fileName, termCsv } from './lib/csv.js';
import { demoBackend } from './data/demo.js';
import { memberView } from './views/member.js';
import { logoMark } from './views/components.js';
import { ledgerView, expensePreview, rosterView, settingsView } from './views/treasurer.js';

import { SUPABASE_URL, SUPABASE_KEY, DEMO } from './config.js';

const api = DEMO || !SUPABASE_URL
  ? demoBackend()
  : (await import('./data/supabase.js')).supabaseBackend(SUPABASE_URL, SUPABASE_KEY);

const root = document.getElementById('app');
const state = {
  phase: 'loading', // loading | signin | sent | offroster | ready | error
  user: null,
  data: null,
  error: '',
  tab: sessionStorage.getItem('ledger-tab') || 'mine',
  filter: 'all',
  search: '',
  rosterFilter: 'all',
  lastCategory: 'Social',
  pendingDelete: null,
  pendingRemove: null,
  busy: false,
  sentTo: '',
};

// ---------- Rendering ----------

const isTreasurer = () => !!state.data?.me?.is_treasurer;
const TABS = [
  { id: 'mine', label: 'My dues' },
  { id: 'ledger', label: 'Ledger', treasurer: true },
  { id: 'roster', label: 'Roster', treasurer: true },
  { id: 'settings', label: 'Settings', treasurer: true },
];

function shell(body) {
  const s = state.data?.settings;
  const tabs = TABS.filter((t) => !t.treasurer || isTreasurer());
  return `
    ${api.mode === 'demo' ? demoBar() : ''}
    <header class="band">
      <div class="wrap">
        <div class="hd">
          <div class="brand">
            ${logoMark()}
            <div><h1>${esc(s?.chapter || 'Chapter')}</h1><p>Dues ledger${s?.term ? ` · ${esc(s.term)}` : ''}</p></div>
          </div>
          ${api.mode === 'live' ? `<div class="who"><span>${esc(state.user?.email)}</span><button class="link" data-action="signout">Sign out</button></div>` : ''}
        </div>
      </div>
    </header>
    <div class="tabbar">
      <div class="wrap tabrow">
        <nav class="tabs" role="tablist">${tabs.map((t) => `<button role="tab" data-tab="${t.id}" aria-selected="${state.tab === t.id}">${t.label}</button>`).join('')}</nav>
        ${themeButton()}
      </div>
    </div>
    <main class="wrap">${body}</main>`;
}

// ---------- Opening flourish ----------
// Once per page load: the big figures count up and the bars fill in.
// Not on later re-renders (filters, saves), and never with reduced motion.
let introDone = false;
function intro() {
  if (introDone) return;
  introDone = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const html = document.documentElement;
  html.classList.add('intro');
  setTimeout(() => html.classList.remove('intro'), 1400);
  root.querySelectorAll('.big, .bsum-top b').forEach((el) => {
    const node = el.firstChild;
    const m = node?.nodeType === 3 && node.textContent.match(/^(−?\$?)([\d,]+)(\.\d+)?$/);
    if (!m) return;
    const target = Number(m[2].replace(/,/g, '') + (m[3] || ''));
    const decimals = m[3] ? m[3].length - 1 : 0;
    const fmt = (n) => m[1] + n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const start = performance.now(), ms = 750;
    const step = (now) => {
      if (!node.isConnected) return; // re-rendered meanwhile
      const t = Math.min((now - start) / ms, 1);
      node.textContent = fmt(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
    };
    node.textContent = fmt(0);
    requestAnimationFrame(step);
  });
}

// ---------- Past balance editor ----------
function openBalance(id) {
  state.balanceFor = id;
  render();
  document.getElementById('bal-amount')?.focus();
}
function closeBalance() {
  if (!state.balanceFor) return;
  state.balanceFor = null;
  render();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBalance(); });

// ---------- Light / dark ----------
// Follows the device until someone picks; the choice is remembered on that device.
const THEME_KEY = 'ledger-theme';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const theme = () => document.documentElement.dataset.theme || (darkQuery.matches ? 'dark' : 'light');
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  render();
}
darkQuery.addEventListener?.('change', () => { if (!document.documentElement.dataset.theme) render(); });

const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><g stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z"/></svg>';
function themeButton() {
  const dark = theme() === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return `<button class="theme-btn" data-action="theme" aria-label="${label}" title="${label}">${dark ? SUN : MOON}</button>`;
}

function demoBar() {
  const opts = api.allMembers()
    .map((m) => `<option value="${esc(m.email)}"${m.email === api.viewAs ? ' selected' : ''}>${esc(m.name)}${m.is_treasurer ? ' (treasurer)' : ` · ${m.class}`}</option>`)
    .join('');
  return `<div class="demo"><div class="wrap"><b>Demo</b><span class="hide-sm">Sample data in this browser. Remove ?demo from the address to use the real ledger.</span>
    <label><span>Viewing as</span> <select id="view-as">${opts}</select></label><button class="link" data-action="reset">Reset</button></div></div>`;
}

function authCard(inner) {
  return `<div class="auth"><div class="auth-brand">${logoMark('big')}<span>Chapter Dues</span></div><div class="auth-card">${inner}</div></div>`;
}

function render() {
  const keep = snapshot();
  let html;
  switch (state.phase) {
    case 'loading':
      html = `<div class="auth"><div class="spinner" aria-label="Loading"></div></div>`;
      break;
    case 'signin':
      html = authCard(`
        <h1>Sign in</h1>
        <p>Use the personal email you gave the treasurer. We'll email you a link, so there's no password to remember.</p>
        <form id="signin-form" class="form">
          <label class="sr" for="signin-email">Email</label>
          <input id="signin-email" data-keep type="email" required autocomplete="email" placeholder="you@gmail.com">
          <button class="btn primary" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
          ${state.signinError ? `<p class="form-error" role="alert">${esc(state.signinError)}</p>` : ''}
        </form>`);
      break;
    case 'sent':
      html = authCard(`
        <h1>Check your inbox</h1>
        <p>We sent a sign-in link to <strong>${esc(state.sentTo)}</strong>. Open it on this device.</p>
        <button class="link" data-action="back">Use a different email</button>`);
      break;
    case 'offroster':
      html = authCard(`
        <h1>You're not on the roster</h1>
        <p>You're signed in as <strong>${esc(state.user?.email)}</strong>, but that email isn't on the chapter roster. Ask the treasurer to add it, then refresh.</p>
        <button class="btn" data-action="signout">Sign out</button>`);
      break;
    case 'error':
      html = authCard(`<h1>Something went wrong</h1><p>${esc(state.error)}</p><button class="btn" data-action="retry">Try again</button>`);
      break;
    default: {
      // Brothers only ever get "My dues", whatever tab was open before.
      if (!isTreasurer()) state.tab = 'mine';
      const view = { mine: memberView, ledger: ledgerView, roster: rosterView, settings: settingsView }[state.tab] || memberView;
      html = shell(view(state));
    }
  }
  root.innerHTML = html;
  restore(keep);
  if (state.phase === 'ready') intro();
  if (state.tab === 'ledger') expensePreview(state);
  if (state.tab === 'settings') { budgetSum(); planSum(); }
}

// Keep half-typed form values and focus through live re-renders.
function snapshot() {
  const vals = {};
  root.querySelectorAll('[data-keep]').forEach((el) => (vals[el.id] = el.type === 'checkbox' ? el.checked : el.value));
  const a = document.activeElement;
  return { vals, focus: a?.id, sel: a && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null };
}
function restore({ vals, focus, sel }) {
  for (const [id, v] of Object.entries(vals)) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = v;
    else if (v !== '') el.value = v;
  }
  const f = focus && document.getElementById(focus);
  if (f) {
    f.focus();
    try { if (sel) f.setSelectionRange(...sel); } catch {}
  }
}

function planSum() {
  const el = document.getElementById('plan-sum');
  if (!el) return;
  const { settings, members } = state.data;
  const n = Math.max(0, Math.floor(Number(document.getElementById('plan-expected').value) || 0));
  const fr = toCents(settings.dues?.Freshman);
  const have = members.filter((m) => m.class === 'Freshman').length;
  const extra = Math.max(0, n - have);
  el.innerHTML = n
    ? `<b>${extra} × ${money(fr, true)} = ${money(extra * fr, true)}</b> added to planned dues · ${have} on the roster now`
    : `${have} Freshmen on the roster now`;
}

function budgetSum() {
  const el = document.getElementById('budget-sum');
  if (!el) return;
  const total = CATEGORIES.reduce((a, _, i) => a + toCents(document.getElementById('budget-' + i).value), 0);
  const exp = expectedFreshmen(state.data.settings, state.data.members);
  const pool = state.data.pool + exp.dues;
  const what = exp.extra ? `expected dues (incl. ${exp.extra} Freshmen)` : 'dues';
  el.innerHTML = `${money(total, true)} budgeted of ${money(pool, true)} in ${what}` +
    (total > pool ? ` · <span class="neg">${money(total - pool, true)} over</span>` : total < pool ? ` · ${money(pool - total, true)} unassigned` : '');
}

let toastTimer;
function toast(msg, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

// ---------- Data ----------

async function refresh() {
  try {
    const d = await api.load(state.user);
    if (!d.me) { state.phase = 'offroster'; state.data = null; return render(); }
    state.data = { ...d, pool: toCents(d.poolDollars) };
    state.phase = 'ready';
  } catch (e) {
    state.phase = 'error';
    state.error = e.message || String(e);
  }
  render();
}

async function act(fn, msg) {
  state.busy = true;
  state.pendingDelete = state.pendingRemove = null;
  try {
    await fn();
    if (msg) toast(msg);
    await refresh();
    return true;
  } catch (e) {
    toast(friendly(e), true);
    return false;
  } finally {
    state.busy = false;
    render();
  }
}

function friendly(e) {
  const m = String(e?.message || e);
  if (/not on the chapter roster|signups not allowed|hook/i.test(m)) return "That email isn't on the chapter roster. Ask your treasurer to add you.";
  if (/rate limit|too many/i.test(m)) return 'Too many sign-in emails just now. Wait a few minutes and try again.';
  if (/expected_freshmen/i.test(m)) return 'Run supabase/expected-freshmen.sql in Supabase first, then try again.';
  if (/start_new_term|term_archive|past_balance|past_note/i.test(m)) return 'Run supabase/past-balance.sql in Supabase first, then try again.';
  if (/duplicate key|already on the roster/i.test(m)) return 'That email is already on the roster.';
  if (/row-level security|permission|treasurer can/i.test(m)) return 'Only the treasurer can make changes.';
  if (/at least one treasurer/i.test(m)) return 'The chapter needs at least one treasurer.';
  if (/fetch|network/i.test(m)) return "Couldn't reach the server. Check your connection.";
  return m;
}

// ---------- Events ----------

root.addEventListener('click', async (e) => {
  if (e.target.classList?.contains('overlay')) { closeBalance(); return; }
  const t = e.target.closest('button, [data-tab]');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) { state.tab = d.tab; state.filter = 'all'; sessionStorage.setItem('ledger-tab', d.tab); render(); scrollTo(0, 0); return; }
  if (d.filter) { state.filter = state.filter === d.filter ? 'all' : d.filter; render(); return; }
  if (d.roster) { state.rosterFilter = d.roster; render(); return; }
  if (d.action === 'signout') { await api.signOut(); state.user = null; state.data = null; state.phase = 'signin'; render(); return; }
  if (d.action === 'back') { state.phase = 'signin'; render(); return; }
  if (d.action === 'retry') { state.phase = 'loading'; render(); refresh(); return; }
  if (d.action === 'theme') { setTheme(theme() === 'dark' ? 'light' : 'dark'); return; }
  if (d.action === 'reset') { api.reset(); toast('Demo data reset'); return; }

  const members = state.data?.members || [];
  if (d.delete) {
    if (state.pendingDelete !== d.delete) { state.pendingDelete = d.delete; render(); return; }
    const ex = state.data.expenses.find((x) => x.id === d.delete);
    act(() => api.deleteExpense(d.delete), `Removed ${ex?.name || 'expense'}`);
    return;
  }
  if (d.paid) {
    const m = members.find((x) => x.id === d.paid);
    act(() => api.updateMember(m.id, { paid: !m.paid }), `${m.name} marked ${m.paid ? 'unpaid' : 'paid'}`);
    return;
  }
  if (d.balance) { openBalance(d.balance); return; }
  if (d.action === 'bal-cancel') { closeBalance(); return; }
  if (d.action === 'bal-clear') {
    const m = members.find((x) => x.id === state.balanceFor);
    if (!m) return;
    const ok = await act(() => api.updateMember(m.id, { past_balance: 0, past_note: null }), `${m.name}'s past balance is paid off`);
    if (ok) closeBalance();
    return;
  }
  if (d.download) {
    const { settings, members, expenses, archive = [] } = state.data;
    const t = d.download === 'current'
      ? { chapter: settings.chapter, term: settings.term, dues: settings.dues, budget: settings.budget, members, expenses }
      : archive.find((x) => x.id === d.download)?.snapshot;
    if (t) { download(fileName(t.chapter, t.term), termCsv(t)); toast(`Downloaded ${t.term}`); }
    return;
  }
  if (d.rename) {
    const m = members.find((x) => x.id === d.rename);
    const typed = prompt(`Full name for ${m.name}, as it should appear on the roster:`, m.name);
    if (typed == null) return;
    const name = typed.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!name) { toast('A name is required.', true); return; }
    if (name === m.name) return;
    act(() => api.updateMember(m.id, { name }), `Renamed ${m.name} to ${name}`);
    return;
  }
  if (d.email) {
    const m = members.find((x) => x.id === d.email);
    const typed = prompt(`${m.email ? 'New' : 'Personal'} email for ${m.name}. He signs in with this.`, m.email || '');
    if (typed == null) return;
    const email = typed.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast(`"${typed}" isn't a valid email.`, true); return; }
    if (email === (m.email || '')) return;
    act(() => api.updateMember(m.id, { email: email || null }), email ? `${m.name} can now sign in with ${email}` : `Removed ${m.name}'s email`);
    return;
  }
  if (d.treasurer) {
    const m = members.find((x) => x.id === d.treasurer);
    act(() => api.updateMember(m.id, { is_treasurer: !m.is_treasurer }), m.is_treasurer ? `${m.name} is no longer a treasurer` : `${m.name} is now a treasurer`);
    return;
  }
  if (d.remove) {
    if (state.pendingRemove !== d.remove) {
      state.pendingRemove = d.remove;
      render();
      root.querySelector(`[data-remove="${CSS.escape(d.remove)}"]`)?.closest('details')?.setAttribute('open', '');
      return;
    }
    const m = members.find((x) => x.id === d.remove);
    act(() => api.removeMember(m.id), `${m.name} removed from the roster`);
  }
});

// Close any open "•••" menu when clicking elsewhere.
document.addEventListener('click', (e) => {
  root.querySelectorAll('details.more[open]').forEach((el) => { if (!el.contains(e.target)) el.removeAttribute('open'); });
  const stale = (state.pendingDelete && !e.target.closest('[data-delete]')) || (state.pendingRemove && !e.target.closest('[data-remove]'))
    || (state.pendingTerm && !e.target.closest('#term-form'));
  if (stale) { state.pendingDelete = state.pendingRemove = null; state.pendingTerm = false; render(); }
});

root.addEventListener('toggle', (e) => {
  if (e.target.classList?.contains('how')) state.howOpen = e.target.open;
}, true);

root.addEventListener('input', (e) => {
  if (e.target.id === 'ex-cost') expensePreview(state);
  if (e.target.id?.startsWith('budget-')) budgetSum();
  if (e.target.id === 'plan-expected') planSum();
  if (e.target.id === 'search') { state.search = e.target.value; render(); }
});

root.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'ex-cat') { state.lastCategory = t.value; expensePreview(state); return; }
  if (t.id === 'view-as') { api.setViewAs(t.value); return; }
  if (t.dataset.class) {
    const m = state.data.members.find((x) => x.id === t.dataset.class);
    act(() => api.updateMember(m.id, { class: t.value }), `${m.name} moved to ${t.value}`);
  }
});

root.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, v = (id) => document.getElementById(id).value;

  if (f.id === 'signin-form') {
    const email = v('signin-email').trim().toLowerCase();
    state.busy = true; state.signinError = ''; render();
    try { await api.sendLink(email); state.sentTo = email; state.phase = 'sent'; }
    catch (err) { state.signinError = friendly(err); }
    state.busy = false; render();
    return;
  }
  if (f.id === 'expense-form') {
    const name = v('ex-name').trim(), cost = toCents(v('ex-cost')) / 100;
    if (!name || !(cost > 0)) return;
    const ok = await act(() => api.addExpense({ name, spent_on: v('ex-date'), cost, category: v('ex-cat') }), `${name} split across ${state.data.members.length} brothers`);
    if (ok) ['ex-name', 'ex-cost'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
    expensePreview(state);
    return;
  }
  if (f.id === 'member-form') {
    const name = v('mem-name').trim();
    const ok = await act(() => api.addMember({ name, email: v('mem-email'), class: v('mem-class') }), `${name} added`);
    if (ok) ['mem-name', 'mem-email'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('mem-name')?.focus();
    return;
  }
  if (f.id === 'general-form') {
    act(() => api.saveSettings({ chapter: v('set-chapter').trim(), term: v('set-term').trim() }), 'Saved');
    return;
  }
  if (f.id === 'dues-form') {
    const dues = Object.fromEntries(CLASSES.map((c) => [c, Math.max(0, Number(v('dues-' + c)) || 0)]));
    act(() => api.saveSettings({ dues }), 'Dues updated');
    return;
  }
  if (f.id === 'plan-form') {
    const expected = Math.min(1000, Math.max(0, Math.floor(Number(v('plan-expected')) || 0)));
    act(() => api.saveSettings({ expected_freshmen: expected }), expected ? `Planning for ${expected} Freshmen` : 'No Freshmen expected');
    return;
  }
  if (f.id === 'balance-form') {
    const m = state.data.members.find((x) => x.id === state.balanceFor);
    if (!m) return;
    const amount = Math.round(Math.max(0, Number(v('bal-amount')) || 0) * 100) / 100;
    const note = v('bal-note').trim().slice(0, 120) || null;
    const ok = await act(() => api.updateMember(m.id, { past_balance: amount, past_note: amount ? note : null }),
      amount ? `${m.name} owes ${money(Math.round(amount * 100))} from before` : `${m.name}'s past balance is cleared`);
    if (ok) closeBalance();
    return;
  }
  if (f.id === 'term-form') {
    const term = v('nt-name').trim();
    if (!term) return;
    if (!state.pendingTerm) { state.pendingTerm = true; render(); return; }
    state.pendingTerm = false;
    const old = state.data.settings.term;
    const ok = await act(() => api.startNewTerm({
      term,
      removeSeniors: document.getElementById('nt-seniors')?.checked,
      moveUp: document.getElementById('nt-moveup')?.checked,
      carryUnpaid: document.getElementById('nt-carry')?.checked,
    }), `${old} is saved. ${term} has started.`);
    if (ok) ['nt-name', 'nt-seniors', 'nt-moveup', 'nt-carry'].forEach((id) => { const el = document.getElementById(id); if (el) { el.value = ''; el.checked = false; } });
    return;
  }
  if (f.id === 'budget-form') {
    const budget = Object.fromEntries(CATEGORIES.map((c, i) => [c.key, Math.max(0, Number(v('budget-' + i)) || 0)]));
    act(() => api.saveSettings({ budget }), 'Budget saved');
  }
});

// ---------- Start ----------

async function start() {
  render();
  state.user = await api.getUser();
  if (!state.user) { state.phase = 'signin'; render(); }
  else await refresh();

  api.onAuthChange(async (user) => {
    const changed = user?.email !== state.user?.email;
    state.user = user;
    if (!user) { state.phase = 'signin'; state.data = null; render(); }
    else if (changed || state.phase !== 'ready') await refresh();
  });
  api.subscribe(() => { if (state.user) refresh(); });
}

start();
