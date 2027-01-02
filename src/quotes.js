// Riktiga kurser till LIVE-världen från Nasdaqs öppna avslutsfiler (MiFID II), 15 minuter fördröjda.
// https://tradereports.nasdaq.com/shares/trade-reports/post-trade
// Filerna är gratis för icke-kommersiellt bruk. Ska spelet tjäna pengar: kontakta dataeurope@nasdaq.com först.
import { REAL } from './engine/real.js';
const BASE = 'https://tradereports.nasdaq.com/api/regulatory/', Q = 'type=POST_TRADE&assetClass=EQUITY', PRE = 'NordicEquity-posttrade-', MAX = 20;
const ISIN = new Map(Object.values(REAL).map(x => [x.isin, x.sym]));
const get = async path => { const r = await fetch(BASE + path, { headers: { accept: 'application/json, application/zip, text/csv, */*', 'user-agent': 'BusinessWorld/1.0 (+https://github.com/pelle201126-eng/business-world)' }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error('Nasdaq svarade ' + r.status); return r; };
// Nasdaq packar filerna som zip med en enda csv i. Den strömmas, för en hel dag är över 60 MB.
function body(buf) {
  const d = new DataView(buf); if (buf.byteLength < 22 || d.getUint32(0, true) !== 0x04034b50) return new Response(buf).body;
  let e = buf.byteLength - 22; while (e > 0 && d.getUint32(e, true) !== 0x06054b50) e--; const c = d.getUint32(e + 16, true), size = d.getUint32(c + 20, true), h = d.getUint32(c + 42, true), at = h + 30 + d.getUint16(h + 26, true) + d.getUint16(h + 28, true), raw = new Response(new Uint8Array(buf, at, size)).body;
  return d.getUint16(c + 10, true) === 8 ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw;
}
// Bara vanliga avslut i orderboken på Stockholmsbörsen (XSTO), First North (SSME) och Spotlight (XSAT), i kronor.
export async function parse(buf, out = {}) {
  const line = l => { const i = l.indexOf(';'), sym = ISIN.get(l.slice(i + 1, i + 13)); if (!sym) return; const c = l.split(';'), px = Number(c[2]), ts = Date.parse(c[0]); if (!(px > 0) || !(ts > 0) || c[4] !== 'SEK' || c[5] !== 'MONE' || c[8] !== 'CLOB' || !['XSTO', 'SSME', 'XSAT'].includes(c[7])) return; if (!out[sym] || ts >= out[sym].ts) out[sym] = { sym, px, ts }; };
  const r = body(buf).getReader(), dec = new TextDecoder(); let rest = ''; for (;;) { const { done, value } = await r.read(); const s = rest + (done ? dec.decode() : dec.decode(value, { stream: true })); let a = 0, b; while ((b = s.indexOf('\n', a)) >= 0) { line(s.slice(a, b)); a = b + 1; } rest = s.slice(a); if (done) { if (rest) line(rest); return out; } }
}
export const dayUrl = d => BASE + `trade-report/download?${Q}&fileName=${PRE}${d}`;
const file = async (name, out) => parse(await (await get(`trade-report/download?${Q}&fileName=${name}`)).arrayBuffer(), out);
// last: namnet på den senast lästa filen. Första gången letas den senaste handelsdagen upp, så att det finns kurser även på en helgdag.
export async function fetchQuotes(last, now = Date.now()) {
  const out = {}, j = await (await get(`trade-reports?${Q}`)).json(), names = (j.reports || []).filter(n => /^NordicEquity-posttrade-\d{4}-\d\d-\d\d(T\d{4})?$/.test(n)).sort(), fresh = names.filter(n => n.includes('T', PRE.length) && (!last || n > last)).slice(-MAX);
  for (let i = 0; i < fresh.length; i += 4) await Promise.all(fresh.slice(i, i + 4).map(n => file(n, out)));
  if (!last) for (let i = 0; i < 5 && Object.keys(out).length < 300; i++) { const day = new Date(now - i * 864e5); if ([0, 6].includes(day.getUTCDay())) continue; try { const old = await file(PRE + day.toISOString().slice(0, 10), {}); for (const k in old) out[k] ||= old[k]; } catch (e) { if (i === 4) console.error('Kurser', String(e?.message || e)); } }
  return { quotes: Object.values(out), last: fresh.at(-1) || last || names.at(-1) || null };
}
