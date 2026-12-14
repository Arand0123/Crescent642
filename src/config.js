// Supabase connection. Both values are public by design: the publishable key
// only allows what the database security rules in supabase/setup.sql permit.
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY at build time override these.
// Add ?demo to the address to try the app on sample data instead.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://vzxfobcokrnhnlfdilox.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_vxVtFw0r_VRaoDpWIJqJpw_G2K-1tGH';
export const DEMO = new URLSearchParams(location.search).has('demo');
