export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Cents to "$1,234.56" (or "$1,235" with whole=true). */
export function money(cents, whole = false) {
  const digits = whole ? 0 : 2;
  const abs = (Math.abs(cents) / 100).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return (cents < 0 ? '−' : '') + '$' + abs;
}

export const pct = (p) => (Math.round(p * 10) / 10).toFixed(1) + '%';

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function shortDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'Brother';
