// Riktiga svenska aktier i LIVE. Kurserna kommer utifrån via servern. Finns ingen kurs går det inte att handla.
import * as K from './core.js';
import { MAIN, FIRST, SPOT } from './aktier.js';
const { act, need, co, post, note, kr, R, nid, int, own } = K;
// Kortnamnet med bindestreck är aktiens kod i spelet (VOLV-B). Spotlight har inga kortnamn i listan, så där är koden aktiens ISIN.
const SEC = { D: 'Dagligvaror', K: 'Konsument', I: 'Industri', T: 'Teknik', H: 'Hälsovård', F: 'Fastigheter', B: 'Finans', M: 'Råvaror', E: 'Energi', U: 'Samhällsservice', C: 'Telekom' }, full = i => /^\d{8}$/.test(i) ? 'SE00' + i : i;
const nq = (s, list) => s.split('\n').map(x => { const [tick, n, sec, isin] = x.split('|'); return { sym: tick.replaceAll(' ', '-'), tick, n, sec: SEC[sec], isin: full(isin), list }; });
export const LISTS = ['Stockholmsbörsen', 'First North', 'Spotlight'];
export const REAL = Object.fromEntries([...nq(MAIN, LISTS[0]), ...nq(FIRST, LISTS[1]), ...SPOT.split('\n').map(x => { const [n, i] = x.split('|'), isin = full(i); return { sym: isin, tick: '', n, sec: '', isin, list: LISTS[2] }; })].map(x => [x.sym, x]));
export const key = s => 'ST:' + s, FEE = .001, SPR = .0005;
export const pxOf = (W, k) => W.stocks[k]?.px ?? (k.startsWith('ST:') ? W.se?.q[k.slice(3)]?.px : 0) ?? 0;
export const init = W => W.se ||= { q: {}, h: {}, orders: [], at: 0, src: null, err: null };
// Svensk handelstid. Helgdagar märks genom att inga nya kurser kommer.
export function isOpen(ms) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(ms).map(x => [x.type, x.value])), m = +p.hour * 60 + +p.minute; return !['Sat', 'Sun'].includes(p.weekday) && m >= 540 && m < 1050; }
const day = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(ms);
const H = (W, h) => h[0] === 'p' ? W.players[h.slice(2)] : W.companies[h.slice(2)];
act.realOrder = (W, p, a) => {
  need(W.mode === 'LIVE' && W.se, 'Riktiga aktier finns bara i LIVE-världen.'); need(own(REAL, a.sym), 'Aktien finns inte.'); const q = W.se.q[a.sym]; need(q?.px > 0, 'Det finns ingen kurs för aktien just nu, så den går inte att handla.'); need(!q.halt, 'Aktien är pausad. Kursen har ändrats så mycket att den måste kontrolleras, till exempel efter en split.');
  const side = a.side === 'sell' ? 'sell' : 'buy', n = int(a.qty, 1, 1e8, 'Antalet'), lim = a.price ? Number(a.price) : null, k = key(a.sym); need(lim === null || (lim > 0 && lim < 1e6), 'Ogiltig kurs.'); let h = 'p:' + p.id; if (a.as) { const c = co(W, p, { cid: a.as }, 'bank'); need(c.form === 'AB', 'Bara aktiebolag kan äga aktier i spelet.'); h = 'c:' + c.id; }
  need(W.se.orders.filter(o => o.h === h).length < 20, 'Max tjugo väntande ordrar.'); const o = { id: nid(W, 'o'), h, sym: a.sym, side, n, lim, ts: W.now || Date.now(), res: 0, cost: 0 }, T = H(W, h);
  if (side === 'buy') { const r = Math.ceil(n * (lim ?? q.px * 1.1) * (1 + FEE)) + 5; if (h[0] === 'p') { need(p.cash >= r, `Du behöver ${kr(r)}. Vi reserverar lite mer än kursen eftersom köpet görs till nästa kurs.`); p.cash -= r; o.res = r; } else need(K.avail(T) >= r, 'Företaget har inte pengarna.'); }
  else { const x = T.holdings[k], pend = W.se.orders.filter(y => y.h === h && y.sym === a.sym && y.side === 'sell' && h[0] === 'c').reduce((s, y) => s + y.n, 0); need((x?.q || 0) - pend >= n, 'Du äger inte så många aktier.'); if (h[0] === 'p') { o.cost = R(x.cost * n / x.q); x.cost -= o.cost; x.q -= n; if (!x.q) delete T.holdings[k]; } }
  W.se.orders.push(o); return { open: isOpen(o.ts) };
};
act.cancelReal = (W, p, a) => { const o = W.se?.orders.find(o => o.id === a.id && (o.h === 'p:' + p.id || (o.h[0] === 'c' && W.companies[o.h.slice(2)] && K.can(W, p.id, W.companies[o.h.slice(2)], 'bank')))); need(o, 'Ordern är redan klar.'); drop(W, o); };
function drop(W, o, why) { W.se.orders = W.se.orders.filter(x => x !== o); if (o.h[0] === 'p') { const p = H(W, o.h); if (!p) return; if (o.side === 'buy') p.cash += o.res; else { const x = p.holdings[key(o.sym)] ||= { q: 0, cost: 0 }; x.q += o.n; x.cost += o.cost; } if (why) note(W, p.id, `Ordern i ${REAL[o.sym].n} togs bort. ${why}`, 'warn'); } else if (why && H(W, o.h)) K.noteCo(W, H(W, o.h), `Ordern i ${REAL[o.sym].n} togs bort. ${why}`, 'warn'); }
export const dropFor = (W, h) => { for (const o of (W.se?.orders || []).filter(o => o.h === h)) drop(W, o); };
function fill(W, o, px) {
  const k = key(o.sym), T = H(W, o.h), nm = REAL[o.sym].n; if (!T || (o.h[0] === 'c' && T.status !== 'active')) return drop(W, o); const p = +(px * (1 + (o.side === 'buy' ? SPR : -SPR))).toFixed(6), amt = R(o.n * p), fee = Math.max(1, R(amt * FEE)), x = T.holdings[k] ||= { q: 0, cost: 0 };
  if (o.side === 'buy') {
    if (o.h[0] === 'p') { if (amt + fee > o.res) { if (!x.q) delete T.holdings[k]; return drop(W, o, 'Kursen steg mer än vad som var reserverat.'); } T.cash += o.res - amt - fee; } else { if (K.avail(T) < amt + fee) { if (!x.q) delete T.holdings[k]; return drop(W, o, 'Pengarna räckte inte.'); } post(W, T, `Köp ${o.n} ${nm}`, [[1350, amt], [6570, fee], [1930, -amt - fee]], 'avräkningsnota'); } x.q += o.n; x.cost += amt;
  } else if (o.h[0] === 'p') { if (!x.q) delete T.holdings[k]; T.cash += amt - fee; T.realized += amt - fee - o.cost; }
  else { if (x.q < o.n) { if (!x.q) delete T.holdings[k]; return drop(W, o, 'Aktierna fanns inte kvar.'); } const cost = R(x.cost * o.n / x.q); x.q -= o.n; x.cost -= cost; if (!x.q) delete T.holdings[k]; post(W, T, `Sälj ${o.n} ${nm}`, [[1930, amt - fee], [6570, fee], [1350, -cost], [amt >= cost ? 3970 : 7970, -(amt - cost)]], 'avräkningsnota'); T.mon.once = (T.mon.once || 0) + amt - cost; }
  W.se.orders = W.se.orders.filter(y => y !== o); const t = `${o.side === 'buy' ? 'Köpte' : 'Sålde'} ${o.n} ${nm} till ${p.toFixed(2)} kr.`; if (o.h[0] === 'p') note(W, T.id, t, 'good'); else K.noteCo(W, T, t, 'good');
}
// quotes: [{sym, px, prev, ts}] där ts är tiden då kursen sattes på den riktiga börsen (ms).
// En order görs bara på en kurs som satts EFTER att ordern lades. Annars kunde man utnyttja att kurserna är fördröjda.
export function applyQuotes(W, quotes, src, at) {
  init(W); for (const k in W.se.h) if (REAL[k]?.list !== LISTS[2]) delete W.se.h[k]; let n = 0; // kurshistorik sparas bara för Spotlight, de andra har TradingViews graf
  for (const x of quotes) { if (!own(REAL, x.sym) || !(x.px > 0) || !(x.px < 1e6) || !(x.ts > 0) || x.ts > at + 120000) continue; const q = W.se.q[x.sym]; if (q && x.ts <= q.ts) continue; const r = q ? x.px / q.px : 1, halt = !!(q && !q.halt && (r < .55 || r > 1.8)); W.se.q[x.sym] = { px: x.px, prev: x.prev > 0 ? x.prev : !q ? x.px : day(x.ts) === day(q.ts) ? q.prev : q.px, ts: x.ts, ...(halt || q?.halt ? { halt: 1 } : {}) }; if (REAL[x.sym].list === LISTS[2]) { (W.se.h[x.sym] ||= []).push(x.px); if (W.se.h[x.sym].length > 250) W.se.h[x.sym].shift(); } n++; if (halt || q?.halt) continue; for (const o of W.se.orders.filter(o => o.sym === x.sym && x.ts > o.ts)) if (o.lim === null || (o.side === 'buy' ? x.px * (1 + SPR) <= o.lim : x.px * (1 - SPR) >= o.lim)) fill(W, o, x.px); }
  W.se.at = at; W.se.src = src; W.se.err = null; return n;
}

// Ägaren lägger in dagens stängningskurser från Nasdaqs dagsfil. Ordrar som lades före sista avslutet avgörs på den kursen.
export function manualQuotes(W, list, now) {
  need(W.mode === 'LIVE', 'Går bara i LIVE.'); need(Array.isArray(list) && list.length <= 1200, 'Filen kunde inte läsas.'); const ok = list.filter(x => x && own(REAL, x.sym) && Number.isFinite(x.px) && x.px > 0 && x.px < 1e6 && Number.isFinite(x.ts) && x.ts <= now && x.ts > now - 10 * 864e5).map(x => ({ sym: x.sym, px: x.px, ts: x.ts }));
  need(ok.length, 'Filen saknar användbara kurser. Välj filen för en dag då börsen var öppen, högst tio dagar gammal.'); const before = init(W).orders.length, n = applyQuotes(W, ok, 'fil', now); need(n, 'De här kurserna är redan inlagda.'); return { n, klara: before - W.se.orders.length, ts: Math.max(...ok.map(x => x.ts)) };
}
// Ägaren öppnar en aktie som pausats efter en stor kursrörelse, när kursen är kontrollerad
export function unhalt(W, sym) { const q = own(W.se?.q || {}, sym) && W.se.q[sym]; need(q?.halt, 'Aktien är inte pausad.'); delete q.halt; return {}; }
