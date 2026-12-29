import { createClient } from '@supabase/supabase-js';

/**
 * Supabase backend. Row-level security in supabase/setup.sql decides what
 * each person can see: a brother gets his own member row, the treasurer
 * gets the whole roster.
 */
export function supabaseBackend(url, key) {
  const db = createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } });
  const ok = ({ data, error }) => {
    if (error) throw error;
    return data;
  };

  return {
    mode: 'live',

    async getUser() {
      const { data } = await db.auth.getSession();
      const u = data.session?.user;
      return u ? { email: (u.email || '').toLowerCase() } : null;
    },

    onAuthChange(cb) {
      db.auth.onAuthStateChange((_event, session) => {
        const u = session?.user;
        cb(u ? { email: (u.email || '').toLowerCase() } : null);
      });
    },

    async sendLink(email) {
      ok(await db.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: location.origin + location.pathname },
      }));
    },

    async signOut() {
      await db.auth.signOut();
    },

    async load(user) {
      const [settings, members, expenses, pool] = await Promise.all([
        db.from('settings').select('*').eq('id', 1).maybeSingle().then(ok),
        db.from('members').select('*').order('name').then(ok),
        db.from('expenses').select('*').order('spent_on', { ascending: false }).then(ok),
        db.rpc('dues_pool').then(ok),
      ]);
      const me = members.find((m) => m.email === user.email) || null;
      // Past terms: treasurers only (others get none). Tolerates new-term.sql not being run yet.
      const archive = me?.is_treasurer
        ? await db.from('term_archive').select('id, term, closed_at, snapshot').order('closed_at', { ascending: false })
            .then((r) => (r.error ? [] : r.data))
        : [];
      return { settings, me, members, expenses, archive, poolDollars: Number(pool) || 0 };
    },

    addExpense: async (e) => ok(await db.from('expenses').insert(e)),
    deleteExpense: async (id) => ok(await db.from('expenses').delete().eq('id', id)),
    saveSettings: async (patch) => ok(await db.from('settings').update(patch).eq('id', 1)),
    addMember: async (m) => ok(await db.from('members').insert({ ...m, email: (m.email || '').trim().toLowerCase() || null })),
    updateMember: async (id, patch) => ok(await db.from('members').update(patch).eq('id', id)),
    removeMember: async (id) => ok(await db.from('members').delete().eq('id', id)),
    startNewTerm: async ({ term, removeSeniors, moveUp, carryUnpaid }) =>
      ok(await db.rpc('start_new_term', { new_term: term, remove_seniors: !!removeSeniors, move_up: !!moveUp, carry_unpaid: !!carryUnpaid })),

    subscribe(onChange) {
      let t;
      const bump = () => { clearTimeout(t); t = setTimeout(onChange, 250); };
      const ch = db.channel('ledger');
      for (const table of ['settings', 'members', 'expenses']) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table }, bump);
      }
      ch.subscribe();
      return () => db.removeChannel(ch);
    },
  };
}
