import { describe, it, expect } from 'vitest';
import { parseWorkbook, categoryFromName } from './importer.js';
import { buildImportSql } from './importSql.js';
import { CATEGORIES } from './ledger.js';

// Same layout as the Spring 2027 template.
const duesAndBudget = [
  ['Class', 'Dues per brother ($)', 'Brothers on roster', 'Total dues ($)'],
  ['Senior', 800, 30, 24000],
  ['Junior', 1150, 32, 36800],
  ['Sophomore', 1350, 24, 32400],
  ['Freshman', 2200, 0, 0],
  ['Total', null, 86, 93200],
  [null, null, null, null],
  ['Category', 'Budget for the term ($)', null, null],
  ['Housing fees (805)', 21000, null, null],
  ['Social', 30000, null, null],
  ['Rush', 6500, null, null],
  ['Brotherhood', 6500, null, null],
  ['Mardi Gras', 58350, null, null],
  ['Senior Week', 4750, null, null],
  ['Misc', 9300, null, null],
  ['Total budgeted', 136400, null, null],
  ['Not yet assigned (dues minus budget)', -43200, null, null],
  ['Budgets add up to more than the dues on the roster', null, null, null],
];
const roster = [
  ['Name', 'Personal email', 'Class', 'Dues paid?', 'Treasurer?'],
  ["David O'Toole", null, 'Senior', 'No', 'No'],
  ['Adam Randall', ' Adam@Example.com ', 'senior', 'Yes', 'No'],
  ['Sean Rappaport', null, 'Sophomore', 'No', 'No'],
];
const book = (over = {}) => ({ 'Start here': [['x']], Roster: roster, 'Dues & Budget': duesAndBudget, 'Expenses so far': [['Expense', 'Category', 'Date', 'Cost ($)'], [null, null, 'Total', 0]], ...over });
const errors = (r) => r.problems.filter((p) => p.level === 'error');

describe('category names', () => {
  it('knows all eight categories, including the workbook labels', () => {
    expect(CATEGORIES.map((c) => c.key)).toEqual(['Housing', 'Social', 'Rush', 'Brotherhood', 'Mardi Gras', 'Float', 'Senior Week', 'Misc']);
    expect(categoryFromName('Housing fees (805)')).toBe('Housing');
    expect(categoryFromName('  senior   WEEK ')).toBe('Senior Week');
    expect(categoryFromName('Formal')).toBe(null);
  });
});

describe('Dues & Budget tab', () => {
  it('reads dues and the seven budgets in the sheet by name', () => {
    const r = parseWorkbook(book());
    expect(errors(r)).toEqual([]);
    expect(r.problems.filter((p) => /left as it is/.test(p.message)).map((p) => p.message)).toEqual(['No budget row for Float, so it was left as it is.']);
    expect(r.dues).toEqual({ Senior: 800, Junior: 1150, Sophomore: 1350, Freshman: 2200 });
    expect(r.budget).toEqual({ Housing: 21000, Social: 30000, Rush: 6500, Brotherhood: 6500, 'Mardi Gras': 58350, 'Senior Week': 4750, Misc: 9300 });
    // Totals and the warning line are not mistaken for categories.
    expect(r.problems.some((p) => /Total|Not yet/.test(p.message))).toBe(false);
  });

  it('matches by column A, not by row position', () => {
    const shuffled = [duesAndBudget[0], ['Misc', 1], [null], ['Senior Week', 2], ['Freshman', 3], ['Housing fees (805)', 4], ['Senior', 5]];
    const r = parseWorkbook(book({ 'Dues & Budget': shuffled }));
    expect(r.budget).toEqual({ Misc: 1, 'Senior Week': 2, Housing: 4 });
    expect(r.dues).toEqual({ Freshman: 3, Senior: 5 });
    // Categories and classes it didn't find are reported and left alone.
    expect(r.problems.filter((p) => /left as it is/.test(p.message))).toHaveLength(7);
  });

  it('flags unknown categories and duplicates', () => {
    const r = parseWorkbook(book({ 'Dues & Budget': [['Category', 'Budget'], ['Formal', 500], ['Rush', 1], ['rush', 2]] }));
    expect(r.problems.find((p) => /Formal/.test(p.message)).level).toBe('warning');
    expect(errors(r).map((p) => p.message)).toEqual(['rush appears twice.']);
  });
});

describe('Roster tab', () => {
  it('reads brothers, with or without an email', () => {
    const r = parseWorkbook(book());
    expect(r.members).toEqual([
      { name: "David O'Toole", email: null, class: 'Senior', paid: false, treasurer: false },
      { name: 'Adam Randall', email: 'adam@example.com', class: 'Senior', paid: true, treasurer: false },
      { name: 'Sean Rappaport', email: null, class: 'Sophomore', paid: false, treasurer: false },
    ]);
    expect(r.problems.find((p) => /2 of 3 brothers have no email/.test(p.message))).toBeTruthy();
  });

  it('finds columns by header, in any order', () => {
    const r = parseWorkbook(book({ Roster: [['Class', 'Name', 'Personal email'], ['Junior', 'Eli Meyer', 'eli@x.com']] }));
    expect(r.members).toEqual([{ name: 'Eli Meyer', email: 'eli@x.com', class: 'Junior', paid: false, treasurer: false }]);
  });

  it('rejects bad classes, bad emails and duplicates', () => {
    const r = parseWorkbook(book({ Roster: [roster[0], ['A B', null, 'Pledge'], ['C D', 'nope', 'Senior'], ['E F', 'e@x.com', 'Senior'], ['G H', 'e@x.com', 'Senior'], ['E  F', null, 'Junior']] }));
    expect(errors(r).map((p) => p.where)).toEqual(['Roster row 2', 'Roster row 3', 'Roster row 5', 'Roster row 6']);
    expect(r.members.map((m) => m.name)).toEqual(['E F']);
  });

  it('warns about first-name-only rows', () => {
    const r = parseWorkbook(book({ Roster: [roster[0], ['Zach', null, 'Senior']] }));
    expect(r.problems.find((p) => /"Zach" has no last name/.test(p.message))).toBeTruthy();
  });
});

describe('Expenses tab', () => {
  it('reads expenses and skips the totals row', () => {
    const r = parseWorkbook(book({
      'Expenses so far': [
        ['Expense', 'Category', 'Date', 'Cost ($)'],
        ['Senior Week bus', 'Senior Week', new Date(Date.UTC(2027, 4, 2)), 1200],
        ['House note', 'Housing fees (805)', '1/15/2027', '$2,100.50'],
        [null, null, 'Total', 3300.5],
      ],
    }));
    expect(errors(r)).toEqual([]);
    expect(r.expenses).toEqual([
      { name: 'Senior Week bus', category: 'Senior Week', spent_on: '2027-05-02', cost: 1200 },
      { name: 'House note', category: 'Housing', spent_on: '2027-01-15', cost: 2100.5 },
    ]);
  });
});

describe('SQL', () => {
  it('escapes quotes and never marks anyone unpaid or removes a treasurer', () => {
    const sql = buildImportSql(parseWorkbook(book()));
    expect(sql).toContain("'David O''Toole'");
    expect(sql).toContain('paid = m.paid or x.paid');
    expect(sql).toContain('is_treasurer = m.is_treasurer or x.treasurer');
    expect(sql).toContain('"Senior Week":4750');
    expect(sql).not.toMatch(/\bdelete\b/i);
  });
});
