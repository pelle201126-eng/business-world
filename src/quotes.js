// Hämtar riktiga aktiekurser till LIVE-världen. Utan nyckel hämtas ingenting och handeln är stängd.
// Kontrollera att ditt avtal med kurstjänsten tillåter att kurserna visas för andra innan du slår på det här.
import { REAL } from './engine/real.js';
export const PROVIDERS = {
  // EODHD: https://eodhd.com/financial-apis/live-ohlcv-stocks-api (kurserna är cirka 15 minuter fördröjda)
  async eodhd(syms, key) {
    const out = []; for (let i = 0; i < syms.length; i += 15) { const part = syms.slice(i, i + 15).map(s => s + '.ST'), u = new URL('https://eodhd.com/api/real-time/' + encodeURIComponent(part[0])); u.searchParams.set('api_token', key); u.searchParams.set('fmt', 'json'); if (part.length > 1) u.searchParams.set('s', part.slice(1).join(',')); const r = await fetch(u, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('Kurstjänsten svarade ' + r.status); const j = await r.json(); for (const x of Array.isArray(j) ? j : [j]) out.push({ sym: String(x.code || '').replace(/\.ST$/, ''), px: Number(x.close), prev: Number(x.previousClose), ts: Number(x.timestamp) * 1000 }); }
    return out.filter(x => x.px > 0 && x.ts > 0);
  },
};
export const configured = env => !!(env.QUOTES_KEY && PROVIDERS[env.QUOTES_PROVIDER || 'eodhd']);
export const fetchQuotes = env => PROVIDERS[env.QUOTES_PROVIDER || 'eodhd'](Object.keys(REAL), env.QUOTES_KEY);
