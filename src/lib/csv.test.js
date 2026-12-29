import { describe, it, expect } from 'vitest';
import { termCsv, fileName } from './csv.js';

const term = {
  chapter: 'Sample Chapter',
  term: 'Spring 2027',
  dues: { Senior: 800, Junior: 1150 },
  budget: { Housing: 21000, 'Senior Week': 4750 },
  members: [
    { name: 'Jordan Weinfeld', email: 'j@x.com', class: 'Junior', paid: false, past_balance: 400, past_note: 'Fall 2026 dues' },
    { name: "David O'Toole", email: null, class: 'Senior', paid: true },
    { name: '=HYPERLINK("http://bad")', email: 'e@x.com', class: 'Senior', paid: false },
  ],
  expenses: [
    { name: 'Bus, round trip', spent_on: '2027-05-01', cost: 1200, category: 'Senior Week' },
    { name: 'House note', spent_on: '2027-01-15', cost: '2100.5', category: 'Housing' },
  ],
};

describe('term spreadsheet', () => {
  const lines = termCsv(term).replace(/^﻿/, '').split('\r\n');

  it('lists the roster by class with dues and paid', () => {
    const i = lines.indexOf('Roster');
    expect(lines[i + 1]).toBe('Name,Email,Class,Dues,Paid,Past balance,Past balance for');
    const davidAt = lines.indexOf("David O'Toole,,Senior,800.00,Yes,0.00,");
    const jordanAt = lines.indexOf('Jordan Weinfeld,j@x.com,Junior,1150.00,No,400.00,Fall 2026 dues');
    expect(davidAt).toBeGreaterThan(i);
    expect(jordanAt).toBeGreaterThan(davidAt); // Seniors before Juniors
  });

  it('neutralises formulas and quotes commas', () => {
    expect(lines).toContain(`"'=HYPERLINK(""http://bad"")",e@x.com,Senior,800.00,No,0.00,`);
    expect(lines).toContain('2027-05-01,"Bus, round trip",Senior Week,1200.00');
  });

  it('sorts expenses by date and totals the budget', () => {
    const i = lines.indexOf('Expenses');
    expect(lines[i + 2]).toBe('2027-01-15,House note,Housing fees (805),2100.50');
    expect(lines).toContain('Housing fees (805),21000.00,2100.50');
    expect(lines).toContain('Senior Week,4750.00,1200.00');
    expect(lines).toContain('Misc,0.00,0.00');
  });

  it('makes a tidy file name', () => {
    expect(fileName('Sample Chapter', 'Spring 2027')).toBe('sample-chapter-spring-2027-dues.csv');
  });
});
