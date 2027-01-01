// Kärnan: slump, tidsmotor, dubbel bokföring, behörigheter, notiser.
import { CFG, VAT } from './config.js';
export class GameError extends Error {}
export const need = (c, m) => { if (!c) throw new GameError(m); };
export const act = {};      // spelarhandlingar  act.namn(W, p, args)
export const on = {};       // processer som blir klara  on.typ(W, process)
export const major = {};    // stora beslut som kan kräva omröstning
export const cfg = W => CFG[W.mode];
export const rnd = W => { W.seed = (W.seed + 0x6D2B79F5) | 0; let t = Math.imul(W.seed ^ W.seed >>> 15, 1 | W.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const between = (W, a, b) => a + rnd(W) * (b - a);
export const irnd = (W, a, b) => Math.floor(between(W, a, b + 1));
export const chance = (W, p) => rnd(W) < p;
export const pick = (W, a) => a[Math.floor(rnd(W) * a.length)];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const R = Math.round;
export const nid = (W, p) => p + (++W.seq).toString(36);
export const kr = n => R(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' kr';
// rundar stokastiskt så att små flöden blir rätt i snitt
export const sround = (W, x) => Math.floor(x) + (rnd(W) < x - Math.floor(x) ? 1 : 0);
export const own = (o, k) => o != null && typeof k === 'string' && Object.hasOwn(o, k);
export const int = (v, min, max, what = 'Beloppet') => { const n = Number(v); need(Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max, `${what} måste vara ett heltal mellan ${kr(min).slice(0, -3)} och ${kr(max).slice(0, -3)}.`); return n; };
export const text = (v, min, max, what) => { const s = String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim(); need(s.length >= min && s.length <= max, `${what} ska vara ${min}–${max} tecken.`); return s; };

// ---------- uppslag ----------
export const P = (W, id) => { need(own(W.players, id), 'Spelaren finns inte.'); return W.players[id]; };
export const C = (W, id) => { need(own(W.companies, id), 'Företaget finns inte.'); return W.companies[id]; };
export const byNick = (W, nick) => { const n = String(nick || '').trim().toLowerCase(); const p = Object.values(W.players).find(p => p.nick.toLowerCase() === n && !p.gone); need(p, 'Hittar ingen spelare med det namnet.'); return p; };
export const holderName = (W, h) => h === 'public' ? 'Allmänheten' : h[0] === 'p' ? W.players[h.slice(2)]?.nick ?? 'Okänd' : W.companies[h.slice(2)]?.name ?? 'Okänt bolag';
export const totalShares = c => Object.values(c.owners).reduce((a, b) => a + b, 0);

// ---------- behörigheter ----------
const PERMS = { vd: ['*'], ekonomi: ['bank', 'book'], salj: ['trade', 'market'], personal: ['staff'], agare: [] };
export const MEMBER_ROLES = { vd: 'VD', ekonomi: 'Ekonomiansvarig', salj: 'Försäljningsansvarig', personal: 'Personalansvarig', agare: 'Passiv ägare' };
export function can(W, pid, c, perm, depth = 0) {
  const m = c.members[pid];
  if (m) { const ps = PERMS[m.role]; if (ps.includes('*') || ps.includes(perm)) return true; }
  if (depth > 5) return false;
  const T = totalShares(c);
  for (const [h, n] of Object.entries(c.owners)) if (h[0] === 'c' && n / T > .5 && W.companies[h.slice(2)] && can(W, pid, W.companies[h.slice(2)], perm, depth + 1)) return true;
  return false;
}
export const visible = (W, pid, c) => !!c.members[pid] || can(W, pid, c, 'bank');
export function co(W, p, a, perm, { active = true } = {}) {
  const c = C(W, a.cid);
  need(can(W, p.id, c, perm), 'Du har inte behörighet till det här i företaget.');
  if (active) need(c.status === 'active', c.status === 'konkurs' ? 'Företaget är i konkurs.' : 'Företaget är inte färdigregistrerat ännu.');
  return c;
}
// Röstvikt som en spelare förfogar över (direkt eller via bolag spelaren styr)
export function weight(W, pid, c) {
  let w = 0; const T = totalShares(c);
  for (const [h, n] of Object.entries(c.owners)) if (h === 'p:' + pid || (h[0] === 'c' && W.companies[h.slice(2)] && can(W, pid, W.companies[h.slice(2)], 'vd'))) w += n / T;
  return w;
}
export const voters = (W, c) => Object.keys(c.members).filter(pid => weight(W, pid, c) > 0);

// ---------- notiser, nyheter, logg ----------
export function note(W, pid, t, kind = 'info', cid) { const p = W.players[pid]; if (!p) return; p.notes.unshift({ id: nid(W, 'n'), t, kind, cid, at: W.clock }); if (p.notes.length > 60) p.notes.length = 60; }
export const noteCo = (W, c, t, kind) => { for (const pid of Object.keys(c.members)) note(W, pid, t, kind, c.id); };
export function news(W, t, cat = 'Ekonomi') { W.news.unshift({ id: nid(W, 'w'), t, cat, day: W.day }); if (W.news.length > 50) W.news.length = 50; }
export const audit = (W, who, what) => W._audit.push({ day: R(W.day), who, what: String(what).slice(0, 300) });

// Brev från spelets myndigheter: bv = registret, sv = skatten
export function letter(W, c, from, t, x) { (c.mail ||= []).unshift({ id: nid(W, 'p'), from, t, x, day: R(W.day), by: pick(W, ['Lena Ek', 'Mats Holm', 'Sofia Berg', 'Daniel Ström', 'Amina Norén']), nr: `${from === 'bv' ? 'R' : 'S'}${String(W.seq).padStart(6, '0')}` }); if (c.mail.length > 40) c.mail.length = 40; }

// ---------- tidsmotor ----------
export function addProc(W, kind, dur, d) {
  const [a, b] = Array.isArray(dur) ? dur : cfg(W).proc[dur];
  const q = { id: nid(W, 'q'), kind, start: W.clock, due: W.clock + R(between(W, a, b) * 1000), ...d };
  W.procs.push(q); return q;
}
export const procOf = (W, kind, cid, k) => W.procs.find(q => q.kind === kind && q.cid === cid && (k === undefined || q.k === k));
export const days = (W, n) => [n * cfg(W).dayMs / 1000, n * cfg(W).dayMs / 1000];

// ---------- dubbel bokföring ----------
// lines: [[konto, belopp]] där positivt = debet, negativt = kredit. Måste alltid summera till 0.
export function post(W, c, txt, lines, ref = '', by = 'System') {
  const L = lines.map(([a, n]) => [a, R(n)]).filter(l => l[1] !== 0);
  if (!L.length) return null;
  const s = L.reduce((x, l) => x + l[1], 0);
  if (s !== 0) throw new Error(`Obalanserad verifikation (${s}): ${txt} ${JSON.stringify(L)}`);
  for (const [a, n] of L) {
    c.acc[a] = (c.acc[a] || 0) + n;
    if (a === 3001 || a === 3040) c.mon.sal = (c.mon.sal || 0) - (ref === 'bokslut' ? 0 : n);
    if (a >= 3000 && ref !== 'bokslut') { if (a < 4000 || (a >= 8200 && a < 8400)) c.mon.rev -= n; else c.mon.cost += n; }
  }
  const v = { cid: c.id, n: ++c.vn, day: R(W.day), t: txt, l: L, ref, by };
  W._vouchers.push(v); c.last.unshift(v); if (c.last.length > 12) c.last.length = 12;
  return v;
}
export const acc = (c, a) => c.acc[a] || 0;
export const sumAcc = (c, a, b) => { let s = 0; for (const k in c.acc) if (k >= a && k <= b) s += c.acc[k]; return s; };
export const cash = c => acc(c, 1930);
export const avail = c => cash(c) + (c.credit?.limit || 0);
export const equity = c => -(sumAcc(c, 2000, 2099) + sumAcc(c, 3000, 8999));
export const result = c => -sumAcc(c, 3000, 8999);
export const debts = c => -sumAcc(c, 2300, 2999);
export const hasBank = c => need(c.bank?.ok, 'Företaget behöver ett företagskonto först.');
// Frivilligt köp – stoppas om pengarna inte finns
export function pay(W, c, net, a, txt, { vat = true, ref = 'kvitto', by } = {}) {
  net = R(net); const v = vat ? R(net * VAT) : 0;
  need(c.bank?.ok, 'Företaget behöver ett företagskonto först.');
  need(avail(c) >= net + v, `Pengarna räcker inte. Det kostar ${kr(net + v)} och ni har ${kr(Math.max(0, avail(c)))} tillgängligt.`);
  post(W, c, txt, [[a, net], [2641, v], [1930, -net - v]], ref, by);
}
// Tvingande kostnad – blir en obetald räkning om kontot är tomt
export function charge(W, c, net, a, txt, { vat = true } = {}) {
  net = R(net); if (net <= 0) return true;
  const v = vat ? R(net * VAT) : 0;
  if (c.bank?.ok && avail(c) >= net + v) { post(W, c, txt, [[a, net], [2641, v], [1930, -net - v]], 'autogiro'); return true; }
  post(W, c, txt + ' (obetald)', [[a, net], [2641, v], [2440, -net - v]], 'faktura');
  c.bills.push({ id: nid(W, 'f'), to: txt, amt: net + v, due: W.day + 5, t: txt }); return false;
}
export const income = (W, c, amt, a, txt) => post(W, c, txt, [[1930, amt], [a, -amt]], 'insättning');
export function flush(W, c) {
  const u = c.u; if (!u) return; c.u = null; u.vat = R(u.vat);
  const cashIn = u.rev + u.vat - u.fee - R(u.fee * VAT) - u.ship - R(u.ship * VAT), fv = R(u.fee * VAT) + R(u.ship * VAT);
  if (u.rev) post(W, c, `Dagskassa: ${u.n} sålda`, [[1930, cashIn], [6570, u.fee], [5710, u.ship], [2641, fv], [3001, -(u.rev - u.srv)], [3040, -u.srv], [2611, -u.vat]], 'dagskassa');
  if (u.cogs) post(W, c, 'Kostnad för sålda varor', [[4010, u.cogs], [1460, -u.cogs]], 'lager');
  if (u.dir) charge(W, c, u.dir, 4010, 'Direkta kostnader för tjänster');
}
export const stockValue = c => Object.values(c.inv).reduce((a, i) => a + i.v, 0);
export const ltm = c => { const h = c.hist.slice(-12); return { rev: h.reduce((a, x) => a + x.rev - (x.xr || 0), 0) + c.mon.rev - (c.mon.xrev || 0), res: h.reduce((a, x) => a + x.core, 0) + c.mon.rev - c.mon.cost - (c.mon.xfer || 0) - (c.mon.once || 0), n: h.length }; };
export const monthRev = c => { const h = c.hist.slice(-3); return h.length ? h.reduce((a, x) => a + x.rev, 0) / h.length : c.mon.rev; };
