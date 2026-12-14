// Reads the "Chapter Dues Ledger" workbook into roster, settings and expenses.
// Pure: takes each tab as rows of cell values, so it works with any xlsx reader.
// Everything is matched by name (tab names, column headers, the class or
// category written in column A), never by cell position.

import { CATEGORIES, CLASSES } from './ledger.js';

const norm = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const text = (v) => (v == null ? '' : v instanceof Date ? v.toISOString() : String(v).trim());

// Category names accepted in the workbook, beyond each category's key and label.
const CATEGORY_ALIASES = { 'housing fees': 'Housing', miscellaneous: 'Misc' };
const CATEGORY_NAMES = new Map(
  CATEGORIES.flatMap((c) => [[norm(c.key), c.key], [norm(c.label), c.key]]).concat(Object.entries(CATEGORY_ALIASES)),
);

/** "Housing fees (805)" -> "Housing"; unknown names -> null. */
export const categoryFromName = (name) => CATEGORY_NAMES.get(norm(name)) || null;

const classFromName = (name) => CLASSES.find((c) => norm(c) === norm(name)) || null;
const yes = (v) => v === true || v === 1 || ['yes', 'y', 'true', 'x'].includes(norm(v));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function money(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = text(v).replace(/[$,\s]/g, '');
  return s === '' ? null : Number(s);
}

function isoDate(v) {
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10); // xlsx dates arrive as UTC midnight
  const s = text(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return null;
}

function findSheet(sheets, name) {
  const key = Object.keys(sheets).find((k) => norm(k) === norm(name));
  return key ? sheets[key] : null;
}

/** Map column headers to indexes. `want` is { field: (normalisedHeader) => boolean }. */
function columns(header, want) {
  const out = {};
  for (const [field, test] of Object.entries(want)) {
    const i = (header || []).findIndex((h) => test(norm(h)));
    if (i >= 0) out[field] = i;
  }
  return out;
}

const blankRow = (row) => !row || row.every((v) => text(v) === '');

/**
 * @param {Record<string, any[][]>} sheets tab name -> rows of cell values
 * @returns {{ dues, budget, members, expenses, problems }}
 *   problems: [{ level: 'error' | 'warning', where, message }]
 */
export function parseWorkbook(sheets) {
  const problems = [];
  const problem = (level, where, message) => problems.push({ level, where, message });

  // ---------- Roster ----------
  const members = [];
  const roster = findSheet(sheets, 'Roster');
  if (!roster) problem('error', 'Roster', 'The workbook has no "Roster" tab.');
  else {
    const col = columns(roster[0], {
      name: (h) => h === 'name',
      email: (h) => h.includes('email'),
      class: (h) => h === 'class',
      paid: (h) => h.startsWith('dues paid') || h === 'paid',
      treasurer: (h) => h.startsWith('treasurer'),
    });
    for (const f of ['name', 'class']) {
      if (col[f] == null) problem('error', 'Roster', `No "${f === 'name' ? 'Name' : 'Class'}" column in row 1.`);
    }
    const byEmail = new Map(), byName = new Map();
    if (col.name != null && col.class != null) {
      roster.slice(1).forEach((row, i) => {
        const where = `Roster row ${i + 2}`;
        if (blankRow(row)) return;
        const name = text(row[col.name]).replace(/\s+/g, ' ');
        if (!name) { problem('warning', where, 'Has details but no name, so it was skipped.'); return; }
        const cls = classFromName(row[col.class]);
        if (!cls) { problem('error', where, `${name}: class "${text(row[col.class])}" isn't Senior, Junior, Sophomore or Freshman.`); return; }
        const email = col.email != null ? text(row[col.email]).toLowerCase() || null : null;
        if (email && !EMAIL.test(email)) { problem('error', where, `${name}: "${email}" isn't a valid email.`); return; }
        if (email && byEmail.has(email)) { problem('error', where, `${name}: ${email} is also used by ${byEmail.get(email)}.`); return; }
        if (byName.has(norm(name))) { problem('error', where, `${name} is listed twice (also row ${byName.get(norm(name))}).`); return; }
        if (!name.includes(' ')) problem('warning', where, `"${name}" has no last name. Add one so he's easy to tell apart.`);
        if (email) byEmail.set(email, name);
        byName.set(norm(name), i + 2);
        members.push({
          name, email, class: cls,
          paid: col.paid != null && yes(row[col.paid]),
          treasurer: col.treasurer != null && yes(row[col.treasurer]),
        });
      });
    }
    const missing = members.filter((m) => !m.email).length;
    if (missing) problem('warning', 'Roster', `${missing} of ${members.length} brothers have no email yet. They count toward the dues split but can't sign in until one is added.`);
  }

  // ---------- Dues & Budget: matched by the name in column A ----------
  const dues = {}, budget = {};
  const db = findSheet(sheets, 'Dues & Budget');
  if (!db) problem('error', 'Dues & Budget', 'The workbook has no "Dues & Budget" tab.');
  else {
    const IGNORE = /^(class|category|total|not yet assigned)/;
    db.forEach((row, i) => {
      const where = `Dues & Budget row ${i + 1}`;
      const label = text(row?.[0]);
      if (!label) return;
      const value = money(row[1]);
      const cls = classFromName(label), cat = categoryFromName(label);
      if (!cls && !cat) {
        if (typeof value === 'number' && !IGNORE.test(norm(label))) problem('warning', where, `"${label}" isn't a class or category, so it was ignored.`);
        return;
      }
      const target = cls ? dues : budget, key = cls || cat;
      if (value == null) { problem('warning', where, `${label} has no amount, so it was left as it is.`); return; }
      if (!(value >= 0)) { problem('error', where, `${label}: "${text(row[1])}" isn't an amount.`); return; }
      if (key in target) { problem('error', where, `${label} appears twice.`); return; }
      target[key] = Math.round(value * 100) / 100;
    });
    for (const c of CLASSES) if (!(c in dues)) problem('warning', 'Dues & Budget', `No dues row for ${c}, so it was left as it is.`);
    for (const c of CATEGORIES) if (!(c.key in budget)) problem('warning', 'Dues & Budget', `No budget row for ${c.label}, so it was left as it is.`);
  }

  // ---------- Expenses ----------
  const expenses = [];
  const ex = findSheet(sheets, 'Expenses so far') || findSheet(sheets, 'Expenses');
  if (ex) {
    const col = columns(ex[0], {
      name: (h) => h === 'expense' || h === 'name',
      category: (h) => h === 'category',
      date: (h) => h === 'date',
      cost: (h) => h.startsWith('cost'),
    });
    const lacking = ['name', 'category', 'date', 'cost'].filter((f) => col[f] == null);
    if (lacking.length) problem('error', 'Expenses', `Missing column(s): ${lacking.join(', ')}.`);
    else {
      ex.slice(1).forEach((row, i) => {
        const where = `Expenses row ${i + 2}`;
        const name = text(row?.[col.name]);
        if (!name) return; // blank rows and the totals at the bottom
        const category = categoryFromName(row[col.category]);
        const spent_on = isoDate(row[col.date]);
        const cost = money(row[col.cost]);
        if (!category) { problem('error', where, `${name}: category "${text(row[col.category])}" isn't one of ${CATEGORIES.map((c) => c.label).join(', ')}.`); return; }
        if (!spent_on) { problem('error', where, `${name}: "${text(row[col.date])}" isn't a date.`); return; }
        if (!(cost > 0)) { problem('error', where, `${name}: cost must be more than $0.`); return; }
        expenses.push({ name: name.slice(0, 200), category, spent_on, cost: Math.round(cost * 100) / 100 });
      });
    }
  }

  return { dues, budget, members, expenses, problems };
}
