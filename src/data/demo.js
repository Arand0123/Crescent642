import { CLASSES } from '../lib/ledger.js';

/**
 * Demo backend: sample chapter kept in this browser's localStorage.
 * It mimics the database's security rules, so "viewing as" a brother
 * shows exactly what that brother would see.
 */
const KEY = 'ledger-demo-v1';
const TREASURER_EMAIL = 'treasurer@demo.chapter';

const NAMES = [
  'Jack Moreau', 'Liam Hayes', 'Noah Bennett', 'Owen Calloway', 'Wyatt Duarte', 'Caleb Fischer', 'Mason Grady', 'Ethan Holt', 'Lucas Ingram', 'Henry Jensen',
  'Carter Keller', 'Grant Landry', 'Miles Mercer', 'Theo Nash', 'Reid Ortega', 'Cole Pruitt', 'Brooks Quinn', 'Tyler Rhodes', 'Evan Sutton', 'Jonah Thibodeaux',
  'Max Underwood', 'Ryan Vance', 'Drew Whitaker', 'Nate Yates', 'Sam Abbott', 'Ben Boudreaux', 'Luke Crane', 'Chase Delacroix', 'Parker Ellison', 'Blake Forde',
  'Tanner Gaines', 'Ross Hebert', 'Dylan Irwin', 'Aiden Judd', 'Hunter Kessler', 'Gavin Lyle', 'Seth Mabry', 'Trent Navarro', 'Wes Olsen', 'Kyle Pierce',
];

const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

function seed() {
  const members = NAMES.map((name, i) => ({
    id: id(),
    name,
    email: name.toLowerCase().replace(/[^a-z]+/g, '.') + '@demo.chapter',
    class: CLASSES[Math.floor(i / 10)],
    paid: i % 7 !== 3 && i % 11 !== 5,
    is_treasurer: false,
    created_at: new Date(2026, 7, 20).toISOString(),
  }));
  members[0].email = TREASURER_EMAIL;
  members[35].email = members[38].email = null; // not collected yet
  Object.assign(members[13], { past_balance: 350, past_note: 'Spring 2026 dues' }); // still owes from before
  members[0].is_treasurer = true;
  const ex = (name, spent_on, cost, category) => ({ id: id(), name, spent_on, cost, category, created_at: spent_on + 'T12:00:00Z' });
  return {
    settings: {
      id: 1,
      chapter: 'Sample Chapter',
      term: 'Fall 2026',
      dues: { Senior: 1500, Junior: 1350, Sophomore: 1200, Freshman: 1000 },
      budget: { Housing: 10100, Social: 14000, Rush: 5000, Brotherhood: 3900, 'Mardi Gras': 6000, Float: 0, 'Senior Week': 2500, Misc: 9000 },
    },
    members,
    expenses: [
      ex('House rent, fall', '2026-09-01', 10100, 'Housing'),
      ex('Nationals per-member fees', '2026-09-05', 5050, 'Misc'),
      ex('Fall rush week', '2026-09-12', 3030, 'Rush'),
      ex('Chapter liability insurance', '2026-09-20', 4040, 'Misc'),
      ex('Philanthropy 5K', '2026-10-04', 1515, 'Misc'),
      ex('Tailgate supplies', '2026-10-10', 1515, 'Social'),
      ex('Brotherhood retreat', '2026-10-25', 2525, 'Brotherhood'),
      ex('Fall date party', '2026-11-14', 1010, 'Social'),
      ex('Mardi Gras krewe deposit', '2026-11-20', 4040, 'Mardi Gras'),
      ex('Spring formal float', '2026-12-11', 7000, 'Social'),
    ],
  };
}

export function demoBackend() {
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { db = seed(); }
  let viewAs = sessionStorage.getItem(KEY + ':as') || TREASURER_EMAIL;
  const listeners = new Set();
  const save = () => {
    localStorage.setItem(KEY, JSON.stringify(db));
    listeners.forEach((fn) => fn());
  };
  const meRow = () => db.members.find((m) => m.email === viewAs);
  const requireTreasurer = () => {
    if (!meRow()?.is_treasurer) throw new Error('Only the treasurer can make changes.');
  };

  return {
    mode: 'demo',
    // Demo-only helpers for the "viewing as" switcher.
    get viewAs() { return viewAs; },
    setViewAs(email) { viewAs = email; sessionStorage.setItem(KEY + ':as', email); listeners.forEach((fn) => fn()); },
    allMembers: () => db.members.filter((m) => m.email).slice().sort((a, b) => CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) || a.name.localeCompare(b.name)),
    reset() { db = seed(); viewAs = TREASURER_EMAIL; sessionStorage.removeItem(KEY + ':as'); save(); },

    async getUser() { return { email: viewAs }; },
    onAuthChange() {},
    async sendLink() {},
    async signOut() {},

    async load() {
      const me = meRow() || null;
      const pool = db.members.reduce((s, m) => s + (Number(db.settings.dues[m.class]) || 0), 0);
      return {
        settings: structuredClone(db.settings),
        me: me && { ...me },
        members: structuredClone(me?.is_treasurer ? db.members : me ? [me] : []),
        expenses: structuredClone(db.expenses),
        archive: structuredClone(me?.is_treasurer ? db.archive || [] : []),
        poolDollars: me ? pool : 0,
      };
    },

    async addExpense(e) { requireTreasurer(); db.expenses.push({ id: id(), created_at: new Date().toISOString(), ...e }); save(); },
    async deleteExpense(eid) { requireTreasurer(); db.expenses = db.expenses.filter((e) => e.id !== eid); save(); },
    async saveSettings(patch) { requireTreasurer(); Object.assign(db.settings, patch); save(); },
    async addMember(m) {
      requireTreasurer();
      const email = (m.email || '').trim().toLowerCase() || null;
      if (email && db.members.some((x) => x.email === email)) throw new Error('That email is already on the roster.');
      db.members.push({ id: id(), paid: false, is_treasurer: false, created_at: new Date().toISOString(), ...m, email });
      save();
    },
    async updateMember(mid, patch) {
      requireTreasurer();
      if (patch.email && db.members.some((x) => x.email === patch.email && x.id !== mid)) throw new Error('That email is already on the roster.'); Object.assign(db.members.find((m) => m.id === mid) || {}, patch); save(); },
    async removeMember(mid) { requireTreasurer(); db.members = db.members.filter((m) => m.id !== mid); save(); },

    // Same steps as start_new_term() in supabase/new-term.sql.
    async startNewTerm({ term, removeSeniors, moveUp, carryUnpaid }) {
      requireTreasurer();
      term = String(term || '').trim();
      if (!term) throw new Error('Give the new term a name');
      if (term.toLowerCase() === String(db.settings.term).toLowerCase()) throw new Error(`The new term needs a different name from ${db.settings.term}`);
      const s = db.settings;
      db.archive = [{
        id: id(), term: s.term, closed_at: new Date().toISOString(),
        snapshot: structuredClone({
          chapter: s.chapter, term: s.term, dues: s.dues, budget: s.budget,
          members: db.members.map(({ name, email, class: cls, paid, past_balance, past_note }) => ({ name, email, class: cls, paid, past_balance: past_balance || 0, past_note: past_note || null })),
          expenses: db.expenses.map(({ name, spent_on, cost, category }) => ({ name, spent_on, cost, category })),
        }),
      }, ...(db.archive || [])];
      if (carryUnpaid) {
        db.members.forEach((m) => {
          const d = Number(s.dues[m.class]) || 0;
          if (m.paid || !d) return;
          m.past_balance = Math.round(((Number(m.past_balance) || 0) + d) * 100) / 100;
          m.past_note = [m.past_note, `${s.term} dues`].filter(Boolean).join('; ');
        });
      }
      db.expenses = [];
      if (removeSeniors) db.members = db.members.filter((m) => m.class !== 'Senior' || m.is_treasurer);
      const UP = { Junior: 'Senior', Sophomore: 'Junior', Freshman: 'Sophomore' };
      if (moveUp) db.members.forEach((m) => { if (UP[m.class]) m.class = UP[m.class]; });
      db.members.forEach((m) => { m.paid = false; });
      s.term = term;
      save();
    },

    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
