// Världen: händelsemotor, makroekonomi, AI-företag, börs, börsnotering, fastigheter, företagsköp, socialt.
import { PRODUCTS, SUPPLIERS, CUSTOMERS, CITIES, PERSONAS, AI_NAMES, LISTED, INDUSTRIES, BANKS, ROLES, FIRST, LAST } from './data.js';
import { EVENTS, WORLD_EVENTS } from './events.js';
import * as K from './core.js';
import { valuation, blank, decide, setMember, stock, nameTaken, payHolders } from './company.js';
import { score } from './finance.js';
import { VENUES, SIZES, EUR, venueReq, runway, publicFloat } from './venues.js';
import { reply } from './bots.js';
import { makeLead } from './trade.js';
const { act, on, major, need, C, P, co, post, pay, charge, note, noteCo, news, kr, R, nid, int, text, own, clamp, rnd, chance, between, irnd, pick } = K;

// ---------- händelsemotor ----------
export const scaleOf = c => clamp(Math.max(K.monthRev(c) / 45000, K.equity(c) / 130000), .45, 90);
const r2 = n => Math.abs(n) < 1000 ? R(n / 10) * 10 : R(n / 100) * 100;
export function spawn(W, c, id, v0 = {}) {
  const E = EVENTS[id]; if (!E || c.status !== 'active' || c.ev.length > 5) return; const S = scaleOf(c), s = c.staff.length ? pick(W, c.staff) : null, ps = Object.keys(c.offers), sups = Object.keys(c.sup);
  const v = { kund: pick(W, CUSTOMERS), lev: SUPPLIERS[sups.length ? pick(W, sups) : 'norrgross'].n, anst: s?.name ?? 'En medarbetare', sid: s?.id, prod: ps.length ? PRODUCTS[pick(W, ps)].n.toLowerCase() : 'varan', konk: pick(W, W.ai)?.name ?? 'En konkurrent', stad: pick(W, Object.keys(CITIES)), bank: BANKS[c.loans[0]?.bank || c.bank?.id || 'malar'].n, S, ...v0 };
  if (E.val) v.a = Math.max(15000, R(valuation(W, c) * E.val * between(W, .8, 1.15) / 1000) * 1000);
  const f = t => t.replace(/\{(\w+)\}/g, (_, k) => k === 'a' ? kr(v.a) : v[k] ?? '');
  c.ev.push({ id: nid(W, 'x'), eid: id, cat: E.cat, t: f(E.t), x: f(E.x), v, exp: W.clock + K.cfg(W).eventTtl * 1000 * (E.sticky ? 2 : 1), ch: E.ch.map(h => ({ t: f(h.t), h: hint(h, S) })) });
  c.evHist[id] = W.day; c.evN = (c.evN || 0) + 1; noteCo(W, c, f(E.t), 'event');
}
const hint = (h, S) => [h.fx.c ? (h.fx.c < 0 ? `kostar ${kr(r2(-h.fx.c * S))}` : `ger ${kr(r2(h.fx.c * S))}`) : '', h.p < 1 ? 'osäkert utfall' : ''].filter(Boolean).join(', ');
export function pickEvent(W, c) {
  const L = Object.values(EVENTS).filter(E => E.w > 0 && (!E.ind || E.ind.includes(c.industry)) && !(W.day - (c.evHist[E.id] ?? -1e9) < E.cd) && (!E.if || E.if(c, W)));
  let t = L.reduce((a, E) => a + E.w, 0) * rnd(W); for (const E of L) if ((t -= E.w) <= 0) return E.id; return L[0]?.id;
}
act.event = (W, p, a) => { const c = co(W, p, a, 'x'.length ? (K.can(W, p.id, C(W, a.cid), 'trade') ? 'trade' : K.can(W, p.id, C(W, a.cid), 'staff') ? 'staff' : 'bank') : ''), e = c.ev.find(e => e.id === a.id); need(e, 'Händelsen är redan avgjord.'); return resolve(W, c, e, int(a.i, 0, e.ch.length - 1, 'Valet'), p.id); };
export function resolve(W, c, e, i, pid) {
  const h = EVENTS[e.eid].ch[i], ok = chance(W, h.p), fx = ok ? h.fx : h.alt || {}; const extra = apply(W, c, fx, e, pid); c.ev = c.ev.filter(x => x !== e);
  const f = t => t.replace(/\{(\w+)\}/g, (_, k) => e.v[k] ?? ''), say = [fx.say ? f(fx.say) : ok ? (h.p < 1 ? 'Det gick vägen.' : 'Klart.') : 'Det gick inte som ni hoppades.', extra].filter(Boolean).join(' ');
  (c.evLog ||= []).unshift({ t: e.t, c: e.ch[i].t, r: say, day: R(W.day), ok, by: pid ? W.players[pid]?.nick : 'Automatiskt' }); if (c.evLog.length > 30) c.evLog.length = 30; return { say, ok };
}
function apply(W, c, fx, e, pid) {
  const v = e.v, S = v.S, out = [], s = c.staff.find(s => s.id === v.sid), flip = n => c.mon.once = (c.mon.once || 0) + n;
  if (fx.invest) { decide(W, pid, c, 'invest', { inv: null, price: v.a, pct: fx.invest }); out.push(`${kr(v.a)} för ${fx.invest} %.`); }
  if (fx.buyout) decide(W, pid, c, 'sell', { price: v.a, buyer: v.konk });
  if (fx.c > 0) { const n = r2(fx.c * S); if (c.bank?.ok) { K.income(W, c, n, 3990, e.t); flip(n); out.push(`+${kr(n)}.`); } }
  if (fx.c < 0) { const n = r2(-fx.c * S), a = fx.ac || 6990; const paid = charge(W, c, n, a, e.t, { vat: ![7010, 8410, 6570].includes(a) }); if (a !== 1220) flip(-n); out.push(`−${kr(n)}${paid ? '' : ', som nu ligger som obetald räkning'}.`); }
  if (fx.rep) { c.rep = clamp(c.rep + fx.rep, 0, 100); out.push(fx.rep > 0 ? 'Ryktet stärks.' : 'Ryktet försämras.'); } if (fx.br) c.brand = clamp(c.brand + fx.br, 0, 100);
  if (fx.mo) for (const x of c.staff) x.mot = clamp(x.mot + fx.mo, 0, 100); if (s) { if (fx.emo) s.mot = clamp(s.mot + fx.emo, 0, 100); if (fx.skill) s.skill = Math.min(99, s.skill + fx.skill); if (fx.raise) s.w = R(s.w * (1 + fx.raise) / 100) * 100, s.mot = Math.min(100, s.mot + 14); if (fx.sick) s.sick = W.day + fx.sick; if (fx.quit) c.staff = c.staff.filter(x => x !== s); }
  if (fx.dem) { c.boosts.push({ k: 'dem', m: fx.dem[0], until: W.day + fx.dem[1] }); out.push(`Efterfrågan ${fx.dem[0] > 1 ? '+' : '−'}${R(Math.abs(fx.dem[0] - 1) * 100)} % i ${fx.dem[1]} dagar.`); } if (fx.sup) { c.boosts.push({ k: 'sup', m: fx.sup[0], until: W.day + fx.sup[1] }); out.push(`Inköpspriser ${fx.sup[0] > 1 ? '+' : '−'}${R(Math.abs(fx.sup[0] - 1) * 100)} % i ${fx.sup[1]} dagar.`); }
  if (fx.inv) { K.flush(W, c); let sum = 0; for (const i of Object.values(c.inv)) { const q = Math.min(i.q, Math.ceil(i.q * fx.inv)); if (q > 0) { const x = q >= i.q ? i.v : R(i.v * q / i.q); i.q -= q; i.v -= x; sum += x; } } if (sum) { post(W, c, e.t, [[4990, sum], [1460, -sum]], 'inventering'); flip(-sum); out.push(`Varor för ${kr(sum)} gick förlorade.`); } }
  if (fx.ord) { const l = makeLead(W, c, fx.ord * S * between(W, .7, 1.2), v.kund); if (l) out.push('Förfrågan ligger under Handel.'); }
  if (fx.delay) for (const q of W.procs) if (q.cid === c.id && q.kind === 'deliver') { q.due += fx.delay * K.cfg(W).dayMs; break; }
  if (fx.rate) for (const l of c.loans) l.rate = Math.max(1, +(l.rate + fx.rate).toFixed(2)); if (fx.credit && c.credit) c.credit.limit = R(c.credit.limit * fx.credit);
  if (fx.badrecv && c.recv.length) { const r = c.recv[0]; r.out = chance(W, fx.badrecv) ? 'late' : 'bad'; r.ld = 12; }
  if (fx.stock && c.sym && W.stocks[c.sym]) { const k = W.stocks[c.sym]; k.px = +(k.px * fx.stock).toFixed(2); k.sent = clamp((k.sent || 1) * (1 + (fx.stock - 1) * .5), .7, 1.4); }
  if (fx.prop || fx.vac) { const x = W.props.find(x => x.id === pick(W, c.props)); if (x) { if (fx.prop) x.loc = +(x.loc * fx.prop).toFixed(3); if (fx.vac) x.vac = Math.min(.9, x.vac + fx.vac); } }
  const x = c.po.find(x => x.id === v.po);
  if (x && (fx.fraudloss || fx.refund)) { const T = x.net + x.vat, back = R(T * (fx.refund || 0)), net = back - R(x.vat * (fx.refund || 0)); post(W, c, `${fx.refund ? 'Återbetalning' : 'Bedrägeriförlust'} ${v.lev}`, [[1930, back], [6990, x.net - net], [1480, -x.net], [2641, -R(x.vat * (fx.refund || 0))]], 'polisanmälan'); flip(-(x.net - net)); c.po = c.po.filter(y => y !== x); }
  if (x && fx.deliver) K.addProc(W, 'deliver', K.days(W, 5), { cid: c.id, k: x.id, label: `${x.qty} ${PRODUCTS[x.pid].n}` });
  if (fx.next) K.addProc(W, 'chain', K.days(W, fx.next[1]), { cid: c.id, k: fx.next[0], v: { kund: v.kund, lev: v.lev, po: v.po, a: v.a, prod: v.prod, konk: v.konk }, hidden: 1 });
  return out.join(' ');
}
on.chain = (W, q) => { const c = W.companies[q.cid]; if (c) { const v = { ...q.v }; for (const k in v) if (v[k] === undefined) delete v[k]; spawn(W, c, q.k, v); } };
export function eventStep(W, c) {
  for (const e of [...c.ev]) { const auto = c.auto.events && W.clock > e.exp - K.cfg(W).eventTtl * 800 && !EVENTS[e.eid].ch.some(h => h.fx.invest || h.fx.buyout); if (W.clock >= e.exp || auto) { const ch = EVENTS[e.eid].ch; let i = ch.length - 1; if (auto) i = 0; if (ch[i].fx.invest || ch[i].fx.buyout) i = ch.length - 1; const r = resolve(W, c, e, i, null); if (!auto) noteCo(W, c, `${e.t}: ni hann inte välja. ${r.say}`, 'warn'); } }
  if (!c.evAt) c.evAt = W.clock + between(W, 25, 45) * 1000; if (W.clock >= c.evAt && c.bank?.ok) { c.evAt = W.clock + between(W, ...K.cfg(W).eventGap) * 1000; if (c.ev.length < 3) { const id = pickEvent(W, c); if (id) spawn(W, c, id); } }
}

// ---------- makroekonomi ----------
export const CATS = ['Elektronik', 'Hem', 'Mode', 'Sport', 'Skönhet', 'Leksaker', 'Livsmedel', 'Råvaror', 'Egen tillverkning', 'Tjänster'];
export const phase = m => m.demand < .78 ? 'Recession' : m.demand < .93 ? 'Lågkonjunktur' : m.demand > 1.12 ? 'Högkonjunktur' : 'Normalläge';
export function macroStep(W, dt) {
  const m = W.macro; W.shocks = W.shocks.filter(s => s.until > W.day); const sum = k => W.shocks.reduce((a, s) => a + (s.m?.[k] || 0), 0);
  m.cycle = clamp(m.cycle + (between(W, -.05, .05) - m.cycle * .01) * Math.sqrt(dt), -1, 1); const go = (k, t, s) => m[k] += (t - m[k]) * s * dt;
  go('demand', 1 + m.cycle * .13 - (m.rate - 2.5) * .012 + sum('demand'), .05); go('infl', 2 + m.cycle * 1.2 + sum('infl'), .04); go('unemp', 7.5 - m.cycle * 1.6 + sum('unemp'), .03); go('energy', 1 + sum('energy'), .06); go('commodity', 1 + m.cycle * .08 + sum('energy') * .2, .04); m.tariff = clamp(.04 + sum('tariff'), 0, .3); m.delay = 1 + sum('delay'); m.price *= 1 + m.infl / 100 / 360 * dt;
  for (const k in m.fx) if (k !== 'SEK') { const t = W.shocks.reduce((a, s) => a * (s.fx?.[k] || 1), 1); m.fx[k] = +(m.fx[k] + ((t - m.fx[k]) * .05 + between(W, -.004, .004)) * dt).toFixed(4); }
  for (const k of CATS) { const c = W.cats[k], td = W.shocks.reduce((a, s) => a * (s.cat?.[k]?.[0] || 1), 1) * (1 + .1 * Math.sin(W.day / 57 + CATS.indexOf(k))), tc = W.shocks.reduce((a, s) => a * (s.cat?.[k]?.[1] || 1), 1); c.dem += ((td - c.dem) * .07 + between(W, -.008, .008)) * dt; c.cost += ((tc - c.cost) * .07 + between(W, -.004, .004)) * dt; }
}
export function worldEvent(W) { const L = WORLD_EVENTS.filter(e => (!e.if || e.if(W.macro)) && !(W.day - (W.wev[e.id] ?? -1e9) < 260)); let t = L.reduce((a, e) => a + (e.w || 1), 0) * rnd(W), e = L[0]; for (const x of L) if ((t -= x.w || 1) <= 0) { e = x; break; } if (!e) return; W.wev[e.id] = W.day; W.shocks.push({ id: e.id, t: e.t, m: e.m, fx: e.fx, cat: e.cat, until: W.day + e.dur }); news(W, e.t, 'Makro'); if (e.stock) for (const s of Object.values(W.stocks)) s.sent = clamp(s.sent * e.stock, .6, 1.4); }
function rateDecision(W) { const m = W.macro, t = clamp(1 + (m.infl - 1) * .9 + m.cycle * .5 + W.shocks.reduce((a, s) => a + (s.m?.rate || 0), 0), .5, 9), d = clamp(R((t - m.rate) * 4) / 4, -.5, .5); if (d) { m.rate = +(m.rate + d).toFixed(2); news(W, `Centralbanken ${d > 0 ? 'höjer' : 'sänker'} styrräntan till ${m.rate} %.`, 'Ränta'); for (const c of Object.values(W.companies)) for (const l of c.loans) l.rate = Math.max(.5, +(l.rate + d).toFixed(2)); } }

// ---------- AI-företag ----------
export function newAI(W, seed) {
  const used = new Set([...W.ai.map(a => a.name), ...Object.values(W.companies).map(c => c.name)]); let name = AI_NAMES.find(n => !used.has(n)); if (!name) name = `${pick(W, LAST)} & ${pick(W, LAST)} Handel`; if (used.has(name)) return;
  const per = pick(W, Object.keys(PERSONAS)), X = PERSONAS[per], cats = ['Elektronik', 'Hem', 'Mode', 'Sport', 'Skönhet', 'Leksaker', 'Livsmedel', 'Egen tillverkning', 'Tjänster'], cat = seed !== undefined ? cats[seed % cats.length] : pick(W, cats), ps = Object.keys(PRODUCTS).filter(p => PRODUCTS[p].cat === cat), a = { id: nid(W, 'a'), name, per, cat, offers: {}, vis: between(W, .1, .24), q: between(W, .6, .85), rep: irnd(W, 42, 74), cost: between(W, .82, 1), cash: irnd(W, 90, 700) * 1000, loan: 0, staff: 1, m: 0, rv: 0, hist: [], born: R(W.day), sale: 0, hidden: 0 };
  for (const p of ps) if (chance(W, .75) || p === ps[0]) a.offers[p] = { price: R(PRODUCTS[p].p * X.price * between(W, .94, 1.06)) }; W.ai.push(a); if (seed === undefined) news(W, `${name} startar verksamhet inom ${cat.toLowerCase()}.`, 'Företag'); return a;
}
export const aiValue = a => { const h = a.hist.slice(-6), ann = h.length ? h.reduce((s, x) => s + x.res, 0) / h.length * 12 : 0; return Math.max(15000, R((a.cash - a.loan + 20000 + Math.max(ann * 2.6, ann * .3)) / 1000) * 1000); };
function aiMonth(W, a) {
  const X = PERSONAS[a.per]; a.staff = Math.max(1, R(a.m / (52000 + 12000 * X.skill))); const fixed = (9000 + a.staff * 46000 * between(W, .9, 1.1)) * W.macro.price, int_ = a.loan * (W.macro.rate + 5) / 1200, res = R(a.m - fixed - int_ - Math.max(0, a.m - fixed) * .206); a.cash += res; a.hist.push({ rev: R(a.rv), res }); if (a.hist.length > 18) a.hist.shift(); a.m = 0; a.rv = 0;
  const good = chance(W, X.skill); // ibland fattas dåliga beslut
  if (res > 0 && a.cash > 60000 && chance(W, .35 * X.grow)) { const inv = R(a.cash * between(W, .1, .3) * X.grow); a.cash -= inv; a.vis = Math.min(.55, a.vis * (good ? 1.1 : 1.01)); if (chance(W, .25)) { const c = Object.keys(PRODUCTS).filter(p => PRODUCTS[p].t === 'good' && !a.offers[p]); if (c.length) { const p = pick(W, c); a.offers[p] = { price: R(PRODUCTS[p].p * X.price) }; news(W, `${a.name} börjar sälja ${PRODUCTS[p].n.toLowerCase()}.`, 'Företag'); } } }
  if (res < 0) { if (good) { a.vis *= .97; for (const o of Object.values(a.offers)) o.price = R(o.price * between(W, .98, 1.05)); } else for (const o of Object.values(a.offers)) o.price = R(o.price * between(W, .86, .97)); } else if (chance(W, .2)) for (const [p, o] of Object.entries(a.offers)) o.price = R(clamp(o.price * between(W, .95, 1.06), PRODUCTS[p].p * .72, PRODUCTS[p].p * 1.3) * (1 + W.macro.infl / 1200));
  if (a.per === 'aggressiv' && chance(W, .06)) { for (const o of Object.values(a.offers)) o.price = R(o.price * .8); news(W, `${a.name} sänker priserna med 20 procent.`, 'Konkurrens'); }
  a.vis = clamp(a.vis + between(W, -.01, .011), .03, .55); a.rep = clamp(a.rep + between(W, -3, 3.2) * 1, 20, 90);
  if (a.cash < 40000 && a.loan < 400000 && chance(W, .2 + X.risk * .5) && a.hist.slice(-3).some(h => h.res > -20000)) { const n = irnd(W, 50, 180) * 1000; a.loan += n; a.cash += n; } else if (a.loan && a.cash > a.loan * 2) { a.cash -= a.loan; a.loan = 0; }
  if (a.sale) { if (chance(W, .12) && !W.procs.some(q => (q.kind === 'bid' || q.kind === 'dd') && q.k === a.id)) a.sale = 0; } else if ((res < 0 && chance(W, .12)) || chance(W, .025)) { a.sale = R(aiValue(a) * between(W, .85, 1.2) / 1000) * 1000; a.hidden = chance(W, .35) ? R(aiValue(a) * between(W, .1, .35)) : 0; news(W, `${a.name} är till salu för ${kr(a.sale)}.`, 'Företag'); }
  if (a.cash < -20000) { W.ai = W.ai.filter(x => x !== a); news(W, `${a.name} har gått i konkurs med skulder på ${kr(a.loan - a.cash)}.`, 'Företag'); return; }
}
export function worldMonth(W) {
  for (const a of [...W.ai]) aiMonth(W, a); while (W.ai.length < 11 && chance(W, .6)) if (!newAI(W)) break; if (!W.ai.some(a => a.sale) && W.ai.length) { const a = pick(W, W.ai); a.sale = R(aiValue(a) * 1.05 / 1000) * 1000; a.hidden = chance(W, .3) ? R(a.sale * .2) : 0; } rateDecision(W); if (chance(W, .62)) worldEvent(W);
  for (const p of Object.values(W.players)) if (p.debt > 0 && (p.on || W.mode === 'LIVE')) { const i = R(p.debt * (W.macro.rate + 6) / 1200), am = Math.min(p.debt, R(p.debt * .03) + 50); if (p.cash >= i + am) { p.cash -= i + am; p.debt -= am; p.score = Math.min(90, p.score + .4); } else { p.debt += i; p.score = Math.max(0, p.score - 4); note(W, p.id, 'Du kunde inte betala på ditt privatlån. Räntan lades på skulden.', 'bad'); } }
  propMonth(W);
}
// köp av AI-företag
act.dd = (W, p, a) => { const x = W.ai.find(x => x.id === a.id && x.sale); need(x, 'Företaget är inte längre till salu.'); need(!p.dd[x.id] && !W.procs.some(q => q.kind === 'dd' && q.pid === p.id && q.k === x.id), 'Granskningen är redan beställd.'); const f = R(Math.max(1500, x.sale * .01)); need(p.cash >= f, `Granskningen kostar ${kr(f)} privat.`); p.cash -= f; K.addProc(W, 'dd', 'dd', { pid: p.id, k: x.id, label: `Due diligence: ${x.name}` }); };
on.dd = (W, q) => { const p = W.players[q.pid], x = W.ai.find(x => x.id === q.k); if (!p || !x) return; p.dd[x.id] = { hid: x.hidden, cash: R(x.cash), loan: x.loan }; note(W, p.id, x.hidden ? `Granskningen av ${x.name} hittade dolda skulder på ${kr(x.hidden)}.` : `Granskningen av ${x.name} hittade inga dolda skulder.`, x.hidden ? 'warn' : 'good'); };
act.bidAI = (W, p, a) => { const x = W.ai.find(x => x.id === a.id && x.sale); need(x, 'Företaget är inte längre till salu.'); const n = int(a.price, 1000, 1e12, 'Budet'); if (a.as) { const c = co(W, { ...p }, { cid: a.as }, 'vd'); need(c.form === 'AB', 'Köparen måste vara ett aktiebolag.'); need(K.avail(c) >= n, 'Företaget har inte pengarna.'); } else need(p.cash >= n, 'Du har inte pengarna privat.'); need(!W.procs.some(q => q.kind === 'bid' && q.pid === p.id), 'Du har redan ett bud ute.'); K.addProc(W, 'bid', 'nego', { pid: p.id, k: x.id, price: n, as: a.as || null, label: `Bud på ${x.name}` }); };
on.bid = (W, q) => {
  const p = W.players[q.pid], x = W.ai.find(x => x.id === q.k); if (!p) return; if (!x?.sale) return note(W, p.id, 'Företaget är inte längre till salu.', 'warn'); if (q.price < x.sale * between(W, .8, .99)) { x.sale = R(x.sale * .97); return note(W, p.id, `${x.name} sa nej till ${kr(q.price)}. Nytt utgångspris ${kr(x.sale)}.`, 'warn'); }
  const m = q.as ? W.companies[q.as] : null; if (q.as ? !(m?.status === 'active' && K.avail(m) >= q.price) : p.cash < q.price) return note(W, p.id, 'Affären föll eftersom pengarna inte fanns kvar.', 'bad');
  const c = acquire(W, x); if (m) { post(W, m, `Förvärv av ${x.name}`, [[1350, q.price], [1930, -q.price]], 'avtal', p.nick); c.owners = { ['c:' + m.id]: 1000 }; c.parentCost = q.price; } else { p.cash -= q.price; p.basis[c.id] = q.price; c.owners = { ['p:' + p.id]: 1000 }; } c.members[p.id] = { role: 'vd', board: true, sign: true, salary: 0 }; note(W, p.id, `Du har köpt ${x.name} för ${kr(q.price)}.${x.hidden && !p.dd[x.id] ? ` Det fanns dolda skulder på ${kr(x.hidden)}.` : ''}`, 'good', c.id); news(W, `${m ? m.name : p.nick} köper ${x.name} för ${kr(q.price)}.`, 'Företag');
};
function acquire(W, x) {
  W.ai = W.ai.filter(y => y !== x); const svc = x.cat === 'Tjänster', ind = svc ? (x.offers.konsulttimme ? 'konsult' : x.offers.licens ? 'programvara' : 'logistik') : x.cat === 'Egen tillverkning' ? 'tillverkning' : 'ehandel', c = blank(W, { name: x.name, form: 'AB', industry: ind, desc: 'Förvärvat företag.', status: 'active', bank: { id: 'malar', ok: true }, tax: { f: 2, vat: 2, emp: 2 }, brand: clamp((x.vis / .22 - .4) * 50, 8, 65), rep: x.rep, orgnr: `55${9000 + W.seq % 1000}-${irnd(W, 1000, 9999)}` }); W.companies[c.id] = c;
  const L = [], cash = R(Math.max(0, x.cash)); let inv = 0; c.channels = { marknadsplats: { day: 0 }, webbshop: { day: 0 } }; if (x.vis > .2) c.channels.butik = { day: 0 };
  for (const p in x.offers) { const Q = PRODUCTS[p]; if (Q.t === 'service' && Q.ind !== ind) continue; if (Q.t !== 'service') { const qty = irnd(W, 15, 45), v = R(qty * (Q.c || Q.p * .4)); stock(c, p, qty, v, x.q); inv += v; } c.offers[p] = { price: x.offers[p].price, sold: 0, avg: 0 }; }
  L.push([1930, cash], [1460, inv], [1220, 30000], [2350, -x.loan], [2440, -x.hidden], [2081, -25000], [2091, -(cash + inv + 30000 - x.loan - x.hidden - 25000)]); post(W, c, 'Ingående balans vid förvärv', L, 'förvärv'); if (x.loan) c.loans.push({ id: nid(W, 'l'), bank: 'malar', left: x.loan, orig: x.loan, rate: +(W.macro.rate + 5).toFixed(2), mon: R(x.loan / 36) }); if (x.hidden) c.bills.push({ id: nid(W, 'f'), to: 'Tidigare leverantör', amt: x.hidden, due: W.day + 20, t: 'Äldre skuld' });
  const roles = svc || ind === 'tillverkning' ? ['tekniker', 'tekniker', 'saljare'] : ['lager', 'saljare', 'lager']; for (let i = 0; i < Math.min(3, Math.max(1, x.staff - 1)); i++) c.staff.push({ id: nid(W, 's'), name: `${pick(W, FIRST)} ${pick(W, LAST)}`, role: roles[i], skill: irnd(W, 40, 80), exp: irnd(W, 1, 12), w: ROLES[roles[i]].w, mot: irnd(W, 45, 75), sick: 0, load: 50, since: R(W.day) });
  c.hist = x.hist.slice(-9).map((h, i) => ({ m: R(W.day / 30) - 9 + i, rev: h.rev, cost: h.rev - h.res, res: h.res, core: h.res, cash: 0, val: 0 })); c.stats.sold = 50; return c;
}
major.sell = (W, c, a) => { const T = K.totalShares(c); for (const [h, n] of Object.entries(c.owners)) { const x = R(a.price * n / T); if (h[0] === 'p' && W.players[h.slice(2)]) { const p = W.players[h.slice(2)], b = p.basis[c.id] || 0, tax = R(Math.max(0, x - b) * .25); p.cash += x - tax; p.realized += x - b - tax; delete p.basis[c.id]; p.history.unshift({ n: c.name, t: `Sålt för ${kr(a.price)}`, day: R(W.day) }); note(W, p.id, `${c.name} såldes. Du fick ${kr(x - tax)} efter skatt.`, 'good'); } else if (h[0] === 'c' && W.companies[h.slice(2)]?.status === 'active') { const o = W.companies[h.slice(2)], k = Math.min(c.parentCost || 0, K.acc(o, 1350)); post(W, o, `Försäljning av ${c.name}`, [[1930, x], [1350, -k], [x >= k ? 3970 : 7970, -(x - k)]], 'avtal'); o.mon.once = (o.mon.once || 0) + x - k; } } news(W, `${a.buyer} köper ${c.name} för ${kr(a.price)}.`, 'Företag'); c.status = 'sålt'; c.ended = R(W.day); W.procs = W.procs.filter(q => q.cid !== c.id); W.offers = W.offers.filter(o => o.cid !== c.id); W.ads = W.ads.filter(x => x.cid !== c.id); for (const id of c.props) { const x = W.props.find(x => x.id === id); if (x) { x.owner = null; x.sale = true; } } c.props = []; c.ev = []; c.offers = {}; c.staff = []; };

// ---------- börsen ----------
export const TICK = n => Math.max(.01, +n.toFixed(2)); const FEE = .001;
const coOf = (W, s) => s.co ? W.companies[s.co] : null, holder = (W, h) => h[0] === 'p' ? W.players[h.slice(2)] : W.companies[h.slice(2)];
export const qty = (W, h, s) => s.co ? coOf(W, s).owners[h] || 0 : holder(W, h).holdings[s.sym]?.q || 0;
const depth = s => Math.max(5, R((s.co ? 9000 : 60000) / s.px));
export const mmAsk = s => TICK(s.px * 1.0025), mmBid = s => TICK(s.px * .9975);
function addQ(W, h, s, q, amt) { // returnerar anskaffningsvärdet vid försäljning
  const o = holder(W, h); if (s.co) { const c = coOf(W, s), old = c.owners[h] || 0; c.owners[h] = old + q; if (h[0] === 'p') { const b = o.basis[c.id] || 0; if (q > 0) { o.basis[c.id] = b + amt; } else { const x = R(b * -q / Math.max(1, old)); o.basis[c.id] = b - x; if (c.owners[h] <= 0) delete o.basis[c.id]; setMember(W, c, h); return x; } setMember(W, c, h); } else { if (q > 0) c.parentCost = (c.parentCost || 0) + amt; else { const x = Math.min(K.acc(o, 1350), R((c.parentCost || 0) * -q / Math.max(1, old))); c.parentCost -= x; if (c.owners[h] <= 0) delete c.owners[h]; return x; } } return 0; }
  const x = o.holdings[s.sym] ||= { q: 0, cost: 0 }; if (q > 0) { x.q += q; x.cost += amt; return 0; } const c = R(x.cost * -q / x.q); x.q += q; x.cost -= c; if (!x.q) delete o.holdings[s.sym]; return c;
}
function fill(W, s, buy, sell, q, px) { // buy/sell: order eller null (marknadsgaranten)
  const amt = R(q * px), fee = R(amt * FEE);
  if (buy) { const o = holder(W, buy.h); if (buy.h[0] === 'p') buy.res -= amt + fee; else post(W, o, `Köp ${q} ${s.sym} à ${px}`, [[1350, amt], [6570, fee], [1930, -amt - fee]], 'avräkningsnota'); addQ(W, buy.h, s, q, amt); buy.left -= q; buy.done += q; buy.sum += amt; } else { W.fund -= amt; if (s.co) coOf(W, s).owners.public = (coOf(W, s).owners.public || 0) + q; }
  if (sell) { const o = holder(W, sell.h); let cost = sell.h[0] === 'p' && !s.co ? 0 : 0; if (sell.h[0] === 'p') { cost = R(sell.cost * q / sell.left); sell.cost -= cost; o.cash += amt - fee; o.realized += amt - fee - cost; } else { cost = addQ(W, sell.h, s, -q); post(W, o, `Sälj ${q} ${s.sym} à ${px}`, [[1930, amt - fee], [6570, fee], [1350, -cost], [amt >= cost ? 3970 : 7970, -(amt - cost)]], 'avräkningsnota'); o.mon.once = (o.mon.once || 0) + amt - cost; } sell.left -= q; sell.done += q; sell.sum += amt; } else { W.fund += amt; if (s.co) coOf(W, s).owners.public -= q; }
  if (!buy || !sell) s.px = TICK(s.px * (1 + (buy ? 1 : -1) * Math.min(.03, amt / (depth(s) * s.px * 55)))); else s.px = px; s.vol += q; s.trades.unshift({ q, px, d: R(W.day) }); if (s.trades.length > 12) s.trades.length = 12;
}
function match(W, s, o) {
  for (let g = 0; g < 60 && o.left > 0; g++) {
    const B = o.side === 'buy', opp = s.book.filter(x => x.side !== o.side && x.h !== o.h && x.left > 0).sort((a, b) => B ? a.px - b.px || a.n - b.n : b.px - a.px || a.n - b.n)[0], mm = B ? mmAsk(s) : mmBid(s), mmq = B ? Math.min(s.mmA, s.co ? coOf(W, s).owners.public || 0 : 1e9) : Math.min(s.mmB, Math.floor(Math.max(0, W.fund) / mm)), ok = p => B ? p <= o.px : p >= o.px;
    if (opp && ok(opp.px) && (mmq <= 0 || (B ? opp.px <= mm : opp.px >= mm))) { const q = Math.min(o.left, opp.left); fill(W, s, B ? o : opp, B ? opp : o, q, opp.px); if (!opp.left) close(W, s, opp); } else if (mmq > 0 && ok(mm)) { const q = Math.min(o.left, mmq); fill(W, s, B ? o : null, B ? null : o, q, mm); if (B) s.mmA -= q; else s.mmB -= q; } else break;
  }
}
function close(W, s, o, cancel) { s.book = s.book.filter(x => x !== o); if (o.h[0] !== 'p') return; const p = holder(W, o.h); if (o.side === 'buy') p.cash += Math.max(0, o.res); else if (o.left > 0) { if (s.co) { const c = coOf(W, s); c.owners[o.h] = (c.owners[o.h] || 0) + o.left; p.basis[c.id] = (p.basis[c.id] || 0) + o.cost; setMember(W, c, o.h); } else { const x = p.holdings[s.sym] ||= { q: 0, cost: 0 }; x.q += o.left; x.cost += o.cost; } } if (o.done) note(W, p.id, `${o.side === 'buy' ? 'Köpte' : 'Sålde'} ${o.done} ${s.sym} till snittkurs ${(o.sum / o.done).toFixed(2)}.`, 'good'); else if (cancel) note(W, p.id, `Ordern i ${s.sym} togs bort.`); }
act.order = (W, p, a) => {
  need(own(W.stocks, a.sym), 'Aktien finns inte.'); const s = W.stocks[a.sym], side = a.side === 'sell' ? 'sell' : 'buy', q = int(a.qty, 1, 1e9, 'Antalet'), lim = a.price ? Number(a.price) : null; need(lim === null || (lim > 0 && lim < 1e7), 'Ogiltig kurs.'); const px = TICK(lim ?? s.px * (side === 'buy' ? 1.04 : .96));
  let h = 'p:' + p.id; if (a.as) { const c = co(W, p, { cid: a.as }, 'bank'); need(c.id !== s.co, 'Företaget kan inte handla sina egna aktier här.'); need(c.form === 'AB', 'Bara aktiebolag kan äga aktier i spelet.'); h = 'c:' + c.id; }
  const o = { id: nid(W, 'o'), n: W.seq, h, side, left: q, px, done: 0, sum: 0, res: 0, cost: 0, day: R(W.day) };
  if (side === 'buy') { const r = Math.ceil(q * px * (1 + FEE)) + 60; if (h[0] === 'p') { need(p.cash >= r, `Du behöver ${kr(r)} för ordern.`); p.cash -= r; o.res = r; } else need(K.avail(holder(W, h)) >= r, 'Företaget har inte pengarna.'); }
  else { need(qty(W, h, s) >= q, 'Du äger inte så många aktier.'); if (h[0] === 'p') { if (s.co) { const c = coOf(W, s); need(!(c.members[p.id]?.role === 'vd' && c.owners[h] === q), 'Som VD kan du inte sälja hela innehavet. Utse en ny VD först.'); need(!(c.lock > W.day && c.founders[p.id] !== undefined), 'Grundare har säljförbud den första tiden efter noteringen.'); } o.cost = addQ(W, h, s, -q, 0); } }
  need(s.book.filter(x => x.h === h).length < 10, 'Max tio öppna ordrar per aktie.'); match(W, s, o); if (!o.left) { close(W, s, o); return { done: o.done, avg: o.sum / o.done }; } if (h[0] === 'c' || lim === null) { const d = o.done; close(W, s, o); need(d > 0 || true); return { done: d, avg: d ? o.sum / d : 0, rest: o.left }; } s.book.push(o); return { done: o.done, open: o.left };
};
act.cancelOrder = (W, p, a) => { for (const s of Object.values(W.stocks)) { const o = s.book.find(o => o.id === a.id && o.h === 'p:' + p.id); if (o) return close(W, s, o, true); } need(false, 'Ordern är redan avslutad.'); };
export function initStocks(W) { W.stocks = {}; if (W.mode === 'LIVE') return; for (const [sym, name, sec, px, yld, beta] of LISTED) { const s = W.stocks[sym] = { sym, name, sec, px, fair: px, beta, sent: 1, shares: irnd(W, 20, 90) * 1e6, eps: +(px / between(W, 11, 24)).toFixed(2), div: +(px * .035).toFixed(2), hist: [], vol: 0, book: [], trades: [], mmA: 0, mmB: 0, q: 0, res: [] }; let p = px * between(W, .85, 1.1); for (let i = 0; i < 60; i++) { p += (px - p) * .06 + p * between(W, -.014, .014); s.hist.push(TICK(p)); } s.hist.push(px); } }
export function stockStep(W, dt, newDay) {
  for (const s of Object.values(W.stocks)) {
    const c = coOf(W, s); if (c && newDay && R(W.day) % 5 === 0) s.fair = Math.max(.05, valuation(W, c) / K.totalShares(c)); s.sent = clamp(s.sent + (1 - s.sent) * .012 * dt + between(W, -.006, .006) * s.beta * Math.sqrt(dt), .6, 1.5); if (!c) s.fair *= 1 + (.07 + (W.macro.demand - 1) * .5 * s.beta) / 360 * dt;
    const g = (rnd(W) + rnd(W) + rnd(W) - 1.5) * .018 * s.beta * Math.sqrt(dt); s.px = TICK(Math.max(.02, s.px + (s.fair * s.sent - s.px) * .035 * dt + s.px * g)); s.mmA = s.mmB = depth(s) * 3; for (const o of [...s.book].sort((a, b) => a.n - b.n)) { if (!o.left) continue; match(W, s, o); if (!o.left) close(W, s, o); }
    if (newDay && (W.mode === 'LIVE' || R(W.day) % 2 === 0)) { s.hist.push(s.px); if (s.hist.length > 120) s.hist.shift(); }
  }
}
export function quarter(W) { for (const s of Object.values(W.stocks)) if (!s.co) { const x = between(W, -.14, .16) + (W.macro.demand - 1) * .4 * s.beta; s.eps = +(s.eps * (1 + x * .6)).toFixed(2); s.fair *= 1 + x * .55; s.sent = clamp(s.sent * (1 + x * .25), .6, 1.5); s.res.unshift({ d: R(W.day), x: R(x * 100) }); s.res.length = Math.min(s.res.length, 6); news(W, `${s.name} rapporterar ${x > .04 ? 'bättre' : x < -.04 ? 'sämre' : 'ungefär som'} ${Math.abs(x) > .04 ? 'än väntat' : 'väntat'}. Vinsten ${x >= 0 ? 'ökar' : 'minskar'} ${Math.abs(R(x * 100))} %.`, 'Börs'); const d = s.div / 4; for (const [l, t] of [[W.players, 'p'], [W.companies, 'c']]) for (const o of Object.values(l)) { const h = o.holdings[s.sym]; if (!h) continue; const n = R(h.q * d); if (!n) continue; if (t === 'p') { const k = R(n * .7); o.cash += k; o.realized += k; note(W, o.id, `Utdelning från ${s.name}: ${kr(k)} efter skatt.`, 'good'); } else if (o.status === 'active') post(W, o, `Utdelning ${s.sym}`, [[1930, n], [8210, -n]], 'avräkningsnota'); } } }

// ---------- börsnotering ----------
export const IPO = ['Val av marknadsplats', 'Rådgivare anlitas', 'Kravkontroll', 'Granskning av finansiell historik', 'Juridisk granskning', 'Börsens utbildning för styrelse och ledning', 'Värdering', 'Prospekt eller memorandum', 'Erbjudandets storlek och pris', 'Investerarpresentation', 'Teckningstid', 'Ansökan och granskning', 'Kompletteringar', 'Beslut och första handelsdagen'];
const ipoGo = (W, c) => K.addProc(W, 'ipo', c.ipo.step === 11 ? 'ipoLong' : 'ipo', { cid: c.id, label: `Börsnotering: ${IPO[c.ipo.step]}` });
major.ipo = (W, c) => { need(!c.ipo && !c.sym, 'Processen pågår redan.'); need(c.form === 'AB', 'Bara aktiebolag kan noteras.'); c.ipo = { v: 2, step: 0, ask: 'place', place: null, log: [] }; };
const miss = (W, c, v, hard) => venueReq(W, c, v).filter(r => !r.ok && !(hard && r.soft));
on.ipo = (W, q) => {
  const c = W.companies[q.cid], x = c?.ipo; if (!x || c.status !== 'active') return; if (x.v !== 2) { c.ipo = null; return noteCo(W, c, 'Noteringsreglerna har uppdaterats. Starta börsnoteringen på nytt.', 'warn'); }
  const i = x.step, V = VENUES[x.place], log = t => x.log[i] = t, fail = t => { c.ipo = null; c.rep -= 3; noteCo(W, c, `Börsnoteringen på ${V.s} avbröts. ${t}`, 'bad'); K.letter(W, c, 'bv', `${V.s}: processen är avslutad`, t); };
  if (i === 2 || i === 11) { const m = miss(W, c, x.place, true); if (m.length) return fail('Kraven uppfylls inte: ' + m.map(r => r.t.toLowerCase()).join(', ') + '.'); } if (i === 1) log(`${V.adv} är anlitad`); if (i === 4) charge(W, c, R(V.fee * .15), 6580, 'Juridisk granskning inför notering');
  if (i === 6) { x.val = valuation(W, c); log(`Bolaget värderas till ${kr(x.val)}`); } if (i === 7) log(`${V.doc} är klart`);
  if (i === 10) { // teckning: intresse avgör hur många som vill köpa och för hur mycket
    const offer = x.val * x.factor * x.size / (100 - x.size); x.int = clamp(between(W, .55, 1.2) * W.macro.demand * (.5 + c.rep / 120) - (x.factor - 1) * 1.7 + (c.brand - 20) / 250, .05, 2.5); const sold = offer * Math.min(1, x.int), ticket = V.min(W) * between(W, 1.5, 2.4); x.sold = R(sold); x.holders = Math.floor(sold / ticket); log(`${x.holders} investerare tecknade för ${kr(sold)} (${R(x.int * 100)} % av erbjudandet)`); if (x.int < .5) return fail(`Erbjudandet tecknades bara till ${R(x.int * 100)} procent och drogs tillbaka.`); }
  if (i === 11) { if (x.holders < V.holders) return fail(`Spridningskravet är inte uppfyllt. ${V.s} kräver ${V.holders} aktieägare med minst ${kr(R(V.min(W)))} var. Ni fick ${x.holders}. Gör ett större erbjudande eller välj en annan marknadsplats.`); if (runway(c, x.sold * .93) <= 0) return fail('Pengarna räcker inte i tolv månader ens med erbjudandet.'); const fl = x.sold / (x.val * x.factor + x.sold) * 100 + publicFloat(c) * (1 - x.size / 100), alt = x.place === 'main' && fl >= 10 && x.sold >= 50e6 * EUR(W) / 1; if (fl < V.float - .5 && !alt) return fail(`Bara ${fl.toFixed(1)} procent skulle vara i allmän ägo. Kravet är ${V.float} procent.`); log(`${fl.toFixed(1)} % i allmän ägo och ${x.holders} nya aktieägare`); }
  if (i === 13) { if (!chance(W, clamp(.62 + x.int * .3, .4, .98))) return fail('Noteringskommittén sa nej. De vill se en stabilare verksamhet.'); return list(W, c, x); }
  x.log[i] ||= 'Klart'; x.step++; x.ask = x.step === 8 ? 'price' : x.step === 12 && chance(W, .45) ? 'kompl' : null; if (x.ask) noteCo(W, c, `Börsnoteringen väntar på ditt beslut: ${IPO[x.step].toLowerCase()}.`, 'event'); else ipoGo(W, c);
};
act.ipoAnswer = (W, p, a) => {
  const c = co(W, p, a, 'vd'), x = c.ipo; need(x?.ask, 'Inget beslut väntar.');
  if (x.ask === 'place') { need(own(VENUES, a.v), 'Välj marknadsplats.'); const V = VENUES[a.v], m = miss(W, c, a.v, true); need(!m.length, `${V.s} kräver också: ${m.map(r => r.t.toLowerCase()).join(', ')}.`); pay(W, c, R(V.fee * .6), 6530, `${V.adv}, ${V.s}`, { by: p.nick }); x.place = a.v; x.log[0] = V.n; x.step = 1; }
  else if (x.ask === 'price') { const f = Number(a.v), z = Number(a.size); need([.85, 1, 1.2].includes(f), 'Välj pris.'); need(SIZES.includes(z), 'Välj hur stor del som ska säljas.'); pay(W, c, R(VENUES[x.place].fee * .25), 6530, 'Prospekt, marknadsföring och emissionsinstitut', { by: p.nick }); x.factor = f; x.size = z; x.log[8] = `${z} % av bolaget, ${f === 1 ? 'enligt värderingen' : f < 1 ? '15 % rabatt' : '20 % över värderingen'}`; x.step = 9; }
  else { pay(W, c, 25000, 6530, 'Kompletterande revision', { by: p.nick }); x.log[12] = 'Revisorn har kompletterat'; x.step = 13; } x.ask = null; ipoGo(W, c);
};
act.ipoStop = (W, p, a) => { const c = co(W, p, a, 'vd'); need(c.ipo, 'Ingen notering pågår.'); c.ipo = null; W.procs = W.procs.filter(q => !(q.kind === 'ipo' && q.cid === c.id)); };
function list(W, c, x) {
  const T = K.totalShares(c), N = 1e6; let left = N, top = null; for (const h in c.owners) { const n = Math.floor(c.owners[h] / T * N); c.owners[h] = n; left -= n; if (!top || n > c.owners[top]) top = h; } c.owners[top] += left; const px = TICK(Math.max(.05, x.val / N * x.factor)), nw = Math.max(1, Math.floor(x.sold / px)), got = R(nw * px), fee = R(got * .05); W.fund -= got;
  c.owners.public = (c.owners.public || 0) + nw; post(W, c, 'Nyemission vid börsnotering', [[1930, got - fee], [2097, -(got - fee)]], 'prospekt'); let sym = c.name.toUpperCase().replace(/[ÅÄ]/g, 'A').replace(/Ö/g, 'O').replace(/[^A-Z]/g, '').slice(0, 4).padEnd(3, 'X'); while (W.stocks[sym]) sym = sym.slice(0, 3) + String.fromCharCode(65 + irnd(W, 0, 25)); const fair = Math.max(.05, valuation(W, c) / K.totalShares(c));
  W.stocks[sym] = { sym, name: c.name, sec: INDUSTRIES[c.industry].n, px, fair, beta: 1.5, sent: clamp(.85 + x.int * .25, .8, 1.3), co: c.id, hist: [px], vol: 0, book: [], trades: [], mmA: 0, mmB: 0, res: [], eps: 0, div: 0, place: VENUES[x.place].s }; c.venue = x.place; c.extH = x.holders; c.sym = sym; c.ipo = null; c.lock = W.day + 90; c.brand = Math.min(100, c.brand + 10); noteCo(W, c, `${c.name} är börsnoterat som ${sym} på ${VENUES[x.place].s} till ${px} kr. Bolaget fick in ${kr(got - fee)}.`, 'good'); news(W, `${c.name} gör debut på ${VENUES[x.place].s} till kursen ${px} kr.`, 'Börs');
}

// ---------- fastigheter ----------
const PT = { bostad: ['Hyreshus', .042], kontor: ['Kontor', .055], butik: ['Butikslokal', .06], lager: ['Lager', .068] };
export function newProp(W) { const type = pick(W, Object.keys(PT)), city = pick(W, Object.keys(CITIES)), rent = irnd(W, 7, type === 'bostad' ? 70 : 90) * 1000; const x = { id: nid(W, 'h'), type, n: `${PT[type][0]}, ${pick(W, ['Storgatan', 'Hamngatan', 'Kvarnvägen', 'Industrivägen', 'Skolgatan', 'Parkvägen', 'Järnvägsgatan'])} ${irnd(W, 1, 88)}`, city, rent, opex: R(rent * between(W, .2, .34)), cond: +between(W, .4, .95).toFixed(2), vac: +between(W, .02, .2).toFixed(2), rl: 1, loc: 1, owner: null, sale: true, cost: 0 }; x.val = pval(W, x); W.props.push(x); }
const pval = (W, x) => R((x.rent * (1 - Math.min(.5, x.vac) * .4) - x.opex) * 12 / (PT[x.type][1] + (W.macro.rate - 2.5) * .0045 + (1.1 - CITIES[x.city]) * .022) * (.72 + x.cond * .32) * (.85 + W.macro.demand * .15) * x.loc / 1000) * 1000;
function propMonth(W) {
  for (const x of W.props) { const c = x.owner && W.companies[x.owner]; if (c?.dorm) continue; x.cond = Math.max(.2, +(x.cond - .003).toFixed(4)); x.rent = R(x.rent * (1 + W.macro.infl / 1500)); const t = clamp(.03 + (x.rl - 1) * 1.3 + (.8 - x.cond) * .22 + (1 - W.macro.demand) * .35 + (1.1 - CITIES[x.city]) * .1, .01, .85); x.vac = clamp(+(x.vac + (t - x.vac) * .3 + between(W, -.02, .02)).toFixed(3), 0, .95); x.val = R(x.val + (pval(W, x) - x.val) * .35);
    if (c?.status === 'active') { const inc = R(x.rent * x.rl * (1 - x.vac)); if (inc && c.bank?.ok) post(W, c, `Hyror ${x.n}`, [[1930, inc], [3911, -inc]], 'hyresavi'); charge(W, c, R(x.opex * W.macro.energy), 5170, `Drift ${x.n}`, { vat: false }); } }
  while (W.props.filter(x => x.sale).length < 9) newProp(W);
}
act.buyProp = (W, p, a) => {
  const c = co(W, p, a, 'bank'), x = W.props.find(x => x.id === a.id && x.sale); K.hasBank(c); need(x, 'Fastigheten är redan såld.'); const bid = a.bid ? int(a.bid, 1000, 1e12, 'Budet') : x.val, pct = int(a.loan || 0, 0, 70, 'Belåningen'); if (bid < x.val) { need(!(x.no?.[c.id] > W.day), 'Säljaren vill inte ta emot fler bud från er just nu.'); if (!chance(W, clamp(1 - (1 - bid / x.val) * 9, 0, 1))) { (x.no ||= {})[c.id] = W.day + 20; return { no: true }; } }
  const sc = score(W, c); need(!pct || sc >= 32, `Banken belånar inte fastigheten. Kreditbetyg ${sc}, minst 32 krävs.`); const loan = R(Math.min(bid, x.val) * pct / 100), stamp = R(bid * .025); need(K.avail(c) >= bid + stamp - loan, `Kontantinsats och lagfart kostar ${kr(bid + stamp - loan)}. Ni har ${kr(Math.max(0, K.avail(c)))}.`);
  post(W, c, `Köp av ${x.n}`, [[1110, bid + stamp], [2350, -loan], [1930, -(bid + stamp - loan)]], 'köpebrev', p.nick); if (loan) c.loans.push({ id: nid(W, 'l'), bank: c.bank.id, left: loan, orig: loan, rate: +(W.macro.rate + 1.7).toFixed(2), mon: Math.max(1, R(loan / 480)), prop: x.id }); x.owner = c.id; x.sale = false; x.cost = bid + stamp; x.no = null; c.props.push(x.id); news(W, `${c.name} köper ${x.n} i ${x.city}.`, 'Fastigheter');
};
act.prop = (W, p, a) => {
  const c = co(W, p, a, 'bank'), x = W.props.find(x => x.id === a.id && x.owner === c.id); need(x, 'Ni äger inte fastigheten.');
  if (a.what === 'sell') { const price = R(x.val * .97), ln = c.loans.find(l => l.prop === x.id), sum = c.props.reduce((s, id) => s + W.props.find(y => y.id === id).cost, 0), book = c.props.length === 1 ? K.acc(c, 1110) : R(K.acc(c, 1110) * x.cost / sum), g = price - book; need(K.avail(c) + price - (ln?.left || 0) >= 0, 'Försäljningen täcker inte lånet.'); post(W, c, `Försäljning av ${x.n}`, [[1930, price - (ln?.left || 0)], [2350, ln?.left || 0], [1110, -book], [g >= 0 ? 3970 : 7970, -g]], 'köpebrev', p.nick); c.mon.once = (c.mon.once || 0) + g; if (ln) c.loans = c.loans.filter(l => l !== ln); c.props = c.props.filter(i => i !== x.id); x.owner = null; x.sale = true; x.cost = 0; x.rl = 1; }
  else if (a.what === 'rent') { const v = Number(a.v); need(v >= .7 && v <= 1.4, 'Hyresnivån ska vara 70–140 procent.'); x.rl = +v.toFixed(2); } else if (a.what === 'reno') { need(x.cond < .93, 'Fastigheten är redan i toppskick.'); need(!K.procOf(W, 'reno', c.id, x.id), 'Renovering pågår.'); const n = R(x.val * (1 - x.cond) * .16); pay(W, c, n, 1110, `Renovering ${x.n}`, { by: p.nick }); x.cost += n; K.addProc(W, 'reno', 'reno', { cid: c.id, k: x.id, label: `Renoverar ${x.n}` }); }
  else if (a.what === 'loan') { const ln = c.loans.find(l => l.prop === x.id), mx = R(x.val * .65) - (ln?.left || 0), n = int(a.v, 1000, 1e12); need(n <= mx, `Banken kan låna ut högst ${kr(Math.max(0, mx))} till mot fastigheten.`); need(score(W, c) >= 32, 'Kreditbetyget är för lågt.'); post(W, c, `Utökat fastighetslån ${x.n}`, [[1930, n], [2350, -n]], 'låneavtal', p.nick); if (ln) { ln.left += n; ln.mon = R(ln.left / 480); } else c.loans.push({ id: nid(W, 'l'), bank: c.bank.id, left: n, orig: n, rate: +(W.macro.rate + 1.7).toFixed(2), mon: R(n / 480), prop: x.id }); } else need(false, 'Okänt val.');
};
on.reno = (W, q) => { const x = W.props.find(x => x.id === q.k), c = W.companies[q.cid]; if (x && c) { x.cond = .96; noteCo(W, c, `Renoveringen av ${x.n} är klar.`, 'good'); } };

// ---------- socialt ----------
export const AD_KINDS = { medgrundare: 'Söker medgrundare', investerare: 'Söker investerare', salu: 'Företag till salu', jobb: 'Söker anställd eller partner', leverantor: 'Leverantör', affar: 'Affärsmöjlighet' };
act.postAd = (W, p, a) => { need(own(AD_KINDS, a.kind), 'Välj typ.'); need(W.ads.filter(x => x.pid === p.id).length < 4, 'Max fyra annonser åt gången.'); if (a.cid) need(C(W, a.cid).members[p.id], 'Du är inte med i det företaget.'); W.ads.unshift({ id: nid(W, 'z'), pid: p.id, cid: a.cid || null, kind: a.kind, t: text(a.title, 3, 60, 'Rubriken'), x: text(a.text, 5, 400, 'Texten'), day: R(W.day) }); if (W.ads.length > 120) W.ads.length = 120; };
act.delAd = (W, p, a) => { W.ads = W.ads.filter(x => !(x.id === a.id && x.pid === p.id)); };
act.message = (W, p, a) => { const x = text(a.text, 1, 500, 'Meddelandet'); if (a.cid) { const c = C(W, a.cid); need(K.visible(W, p.id, c), 'Du är inte med i företaget.'); (c.chat ||= []).push({ f: p.id, x, at: Date.now() }); if (c.chat.length > 60) c.chat.shift(); return; } const t = a.to ? P(W, a.to) : K.byNick(W, a.nick); need(t.id !== p.id, 'Du kan inte skriva till dig själv.'); need(!t.blocked.includes(p.id) && !p.blocked.includes(t.id), 'Det går inte att skicka meddelanden mellan er.'); W.dm.push({ id: nid(W, 'm'), f: p.id, t: t.id, x, at: Date.now() }); if (W.dm.length > 1500) W.dm.shift(); note(W, t.id, `Meddelande från ${p.nick}`, 'msg'); if (t.bot && !p.bot && !W.dm.slice(-20).some(m => m.f === t.id && m.t === p.id)) { W.dm.push({ id: nid(W, 'm'), f: t.id, t: p.id, x: reply(t), at: Date.now() }); note(W, p.id, `Meddelande från ${t.nick}`, 'msg'); } return { to: t.id }; };
act.block = (W, p, a) => { const t = P(W, a.id); p.blocked = p.blocked.includes(t.id) ? p.blocked.filter(x => x !== t.id) : [...p.blocked, t.id].slice(0, 200); };
act.profile = (W, p, a) => { p.bio = text(a.bio, 0, 300, 'Presentationen'); p.seek = text(a.seek, 0, 80, 'Söker'); };
act.readNotes = (W, p) => { p.read = W.seq; };
