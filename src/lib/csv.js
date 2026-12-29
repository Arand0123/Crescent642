// A term as one spreadsheet (CSV): roster with paid status, expenses, budget vs spent.
import { CATEGORIES, CLASSES, categoryOf, toCents } from './ledger.js';

// Text that a spreadsheet would treat as a formula gets a leading apostrophe.
const text = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const amount = (cents) => (cents / 100).toFixed(2);
const row = (...cells) => cells.join(',');

/**
 * @param {{ chapter, term, dues, budget, members: {name,email,class,paid}[], expenses: {name,spent_on,cost,category}[] }} t
 */
export function termCsv(t) {
  const dues = (cls) => toCents(t.dues?.[cls]);
  const members = (t.members || []).slice().sort((a, b) => CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) || String(a.name).localeCompare(String(b.name)));
  const expenses = (t.expenses || []).slice().sort((a, b) => String(a.spent_on).localeCompare(String(b.spent_on)));
  const spent = {};
  for (const e of expenses) spent[categoryOf(e.category).key] = (spent[categoryOf(e.category).key] || 0) + toCents(e.cost);

  const lines = [
    row(text(`${t.chapter || 'Chapter'} dues`), text(t.term || '')),
    '',
    'Roster',
    row('Name', 'Email', 'Class', 'Dues', 'Paid', 'Past balance', 'Past balance for'),
    ...members.map((m) => row(text(m.name), text(m.email || ''), text(m.class), amount(dues(m.class)), m.paid ? 'Yes' : 'No', amount(toCents(m.past_balance)), text(m.past_note || ''))),
    '',
    'Expenses',
    row('Date', 'Expense', 'Category', 'Cost'),
    ...expenses.map((e) => row(text(e.spent_on), text(e.name), text(categoryOf(e.category).label), amount(toCents(e.cost)))),
    '',
    'Budget',
    row('Category', 'Budget', 'Spent'),
    ...CATEGORIES.map((c) => row(text(c.label), amount(toCents(t.budget?.[c.key])), amount(spent[c.key] || 0))),
  ];
  return '﻿' + lines.join('\r\n') + '\r\n'; // BOM so Excel reads names correctly
}

/** Save text as a file in the browser. */
export function download(filename, content, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileName = (chapter, term) =>
  `${String(chapter || 'chapter')}-${String(term || 'term')}-dues.csv`.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/-+/g, '-');
