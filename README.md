# Chapter Dues

A dues ledger for a chapter. Every expense is split across the roster by dues, so each brother can see exactly what his dues paid for. The treasurer logs expenses, manages the roster and tracks who has paid.

- **Brothers** sign in with a magic link and see their own dues, their share of every expense, and the chapter budget.
- **The treasurer** also gets Ledger, Roster and Settings tabs.
- Changes show up live for everyone.
- Security lives in the database (`supabase/setup.sql`): brothers can't see each other's rows or change anything.

## Try it now (demo mode)

```bash
npm install
npm run dev
```

Add `?demo` to the address (e.g. `localhost:5173/?demo`) to run on sample data stored in your browser. Use **Viewing as** in the top strip to see it as the treasurer or as any brother.

## Go live

1. Create a project at [supabase.com](https://supabase.com).
2. Open `supabase/setup.sql`, edit the last section with your name, email and class, then paste it all into **SQL Editor > New query > Run**.
3. In **Authentication > URL Configuration**, set the Site URL (and add a redirect URL) to wherever you host the app.
4. Put the project URL and publishable key in `src/config.js` (or set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
5. `npm run build` and host the `dist/` folder on any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages).

## Development

```bash
npm test        # money math tests
npm run build   # production build in dist/
```

Code map: `src/lib` (math and formatting), `src/data` (Supabase and demo backends with the same interface), `src/views` (screens), `src/styles.css`.
