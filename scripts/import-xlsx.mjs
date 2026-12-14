#!/usr/bin/env node
// Turns a Chapter Dues workbook into one SQL file to paste into Supabase's SQL Editor.
//   npm run import -- path/to/workbook.xlsx [out.sql]
// Writes supabase/import.local.sql by default (git-ignored: it holds names and emails).
// Refuses to write anything if the workbook has errors.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import readXlsxFile from 'read-excel-file/node';
import { parseWorkbook } from '../src/lib/importer.js';
import { buildImportSql } from '../src/lib/importSql.js';

const [file, out = 'supabase/import.local.sql'] = process.argv.slice(2);
if (!file) { console.error('Usage: npm run import -- workbook.xlsx [out.sql]'); process.exit(2); }

const sheets = Object.fromEntries((await readXlsxFile(file)).map((s) => [s.sheet, s.data]));
const result = parseWorkbook(sheets);

const money = (n) => '$' + n.toLocaleString('en-US');
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const byClass = result.members.reduce((a, m) => ((a[m.class] = (a[m.class] || 0) + 1), a), {});
const duesTotal = Object.entries(byClass).reduce((a, [c, n]) => a + n * (result.dues[c] || 0), 0);

console.error(`Roster: ${result.members.length} brothers (${Object.entries(byClass).map(([c, n]) => `${n} ${c}`).join(', ')})`);
console.error(`Dues: ${Object.entries(result.dues).map(([c, v]) => `${c} ${money(v)}`).join(', ')}  ->  ${money(duesTotal)} total`);
console.error(`Budget: ${Object.entries(result.budget).map(([c, v]) => `${c} ${money(v)}`).join(', ')}  ->  ${money(sum(result.budget))} total`);
if (sum(result.budget) > duesTotal) console.error(`Note: budgets are ${money(sum(result.budget) - duesTotal)} more than the roster's dues.`);
console.error(`Expenses: ${result.expenses.length}`);
for (const p of result.problems) console.error(`${p.level === 'error' ? 'ERROR' : 'note '}  ${p.where}: ${p.message}`);

const errors = result.problems.filter((p) => p.level === 'error').length;
if (errors) { console.error(`\n${errors} error(s). Fix the workbook and run again; nothing was written.`); process.exit(1); }

const preamble = readFileSync(new URL('../supabase/migrate-senior-week.sql', import.meta.url), 'utf8');
writeFileSync(out, buildImportSql(result, { preamble, source: basename(file) }));
console.error(`\nWrote ${out}`);
