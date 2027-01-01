// Inköp, lager, försäljning, B2B, marknadsföring och personal.
import { PRODUCTS, SUPPLIERS, COUNTRIES, CAMPAIGNS, CHANNELS, LEASES, ROLES, CUSTOMERS, FIRST, LAST, INDUSTRIES } from './data.js';
import { VAT, AG } from './config.js';
import * as K from './core.js';
import { stock } from './company.js';
import { score } from './finance.js';
const { act, on, need, co, post, pay, noteCo, kr, R, nid, int, own, clamp, chance, between, pick } = K;
const has = (c, r) => c.staff.filter(s => s.role === r && !s.sick);
export const prod = s => s.sick ? 0 : clamp((.45 + s.skill / 130) * (.5 + s.mot / 130), .1, 1.4);
const eff = (c, r) => has(c, r).reduce((a, s) => a + prod(s), 0);
export const founders = c => Math.min(3, Object.values(c.members).filter(m => m.role !== 'agare').length);
const leased = (c, k) => c.leases.reduce((a, l) => a + (LEASES[l.item][k] || 0), 0);
export const caps = c => ({ pack: R(9 * founders(c) + eff(c, 'lager') * 40 + leased(c, 'pack')), make: +(1.5 * founders(c) + eff(c, 'tekniker') * 7 + leased(c, 'prod')).toFixed(1), serv: +(4 * founders(c) + eff(c, 'tekniker') * 6 + eff(c, 'utvecklare') * 8 + leased(c, 'serv')).toFixed(1) });
export const boost = (c, k) => c.boosts.filter(b => b.k === k).reduce((a, b) => a * b.m, 1);

// ---------- leverantörer ----------
export function quote(W, c, sid, pid, qty) {
  const S = SUPPLIERS[sid], p = PRODUCTS[pid], L = COUNTRIES[S.land], d = c.deals[sid], deal = d && d.until > W.day ? d.disc : 0;
  let unit = p.c * S.lvl * W.cats[p.cat].cost * W.macro.price * W.macro.fx[L.cur] * (1 - deal) * boost(c, 'sup') * (pid === 'tra' || pid === 'metall' ? W.macro.commodity : 1);
  const g = unit * qty; unit *= g > 400000 ? .88 : g > 100000 ? .92 : g > 20000 ? .96 : 1;
  const goods = R(unit * qty), freight = R((140 + qty * Math.max(2, p.f * .12)) * L.ship * W.macro.energy * (has(c, 'logistiker').length ? .88 : 1)), duty = R(goods * (L.duty + (L.duty ? W.macro.tariff : 0))), net = goods + freight + duty;
  return { unit: +unit.toFixed(2), goods, freight, duty, net, vat: S.land === 'SE' ? R(net * VAT) : 0, min: S.min, disc: deal, days: R(S.lead * (has(c, 'logistiker').length ? .82 : 1)) };
}
const creditCap = (c, sid) => R(12000 + (c.sup[sid]?.sum || 0) * .5 + Math.max(0, K.equity(c)) * .35);
export function buy(W, c, sid, pid, qty, by) {
  const S = SUPPLIERS[sid]; need(S.cats.includes(PRODUCTS[pid].cat), `${S.n} säljer inte den varan.`); K.hasBank(c);
  const q = quote(W, c, sid, pid, qty); need(q.goods >= S.min, `${S.n} kräver minst ${kr(S.min)} per order. Din order är på ${kr(q.goods)}.`); need(c.po.length < 30, 'För många öppna beställningar.');
  if (S.terms === 'pre') { need(K.avail(c) >= q.net + q.vat, `Förskottet är ${kr(q.net + q.vat)}. Ni har ${kr(Math.max(0, K.avail(c)))}.`); post(W, c, `Förskott ${S.n}: ${qty} ${PRODUCTS[pid].n}`, [[1480, q.net], [2641, q.vat], [1930, -q.net - q.vat]], 'order', by); }
  else { const o = c.bills.filter(b => b.sid === sid).reduce((a, b) => a + b.amt, 0) + c.po.filter(x => x.sid === sid).reduce((a, x) => a + x.net + x.vat, 0); need(!c.bills.some(b => b.sid === sid && b.due < W.day), `${S.n} levererar inte förrän den förfallna fakturan är betald.`); need(o + q.net + q.vat <= creditCap(c, sid), `${S.n} ger er högst ${kr(creditCap(c, sid))} i fakturakredit. ${o ? `Ni har redan ${kr(o)} utestående.` : 'Beställ mindre eller bygg upp historik.'}`); }
  const d = S.lead * between(W, .85, 1.2) * K.cfg(W).deliveryDayFactor * W.macro.delay * (has(c, 'logistiker').length ? .82 : 1), x = { id: nid(W, 'b'), sid, pid, qty, net: q.net, vat: q.vat, pre: S.terms === 'pre', day: R(W.day) };
  c.po.push(x); c.lastSup = { ...(c.lastSup || {}), [pid]: sid }; K.addProc(W, 'deliver', K.days(W, d), { cid: c.id, k: x.id, label: `${qty} ${PRODUCTS[pid].n} från ${S.n}` }); return x;
}
act.buy = (W, p, a) => { const c = co(W, p, a, 'trade'); need(own(SUPPLIERS, a.sid) && own(PRODUCTS, a.pid), 'Välj leverantör och vara.'); buy(W, c, a.sid, a.pid, int(a.qty, 1, 1e6, 'Antalet'), p.nick); K.audit(W, p.nick, `${c.name}: order ${a.qty} ${a.pid} från ${a.sid}`); };
on.deliver = (W, q) => {
  const c = W.companies[q.cid], x = c?.po.find(x => x.id === q.k); if (!x || c.status !== 'active') return; const S = SUPPLIERS[x.sid], h = c.sup[x.sid] ||= { n: 0, sum: 0, bad: 0 };
  if (!x.tried) { x.tried = 1; const fraud = x.sid === 'goldport' ? (h.n ? .18 : .32) : x.pre ? (1 - S.rel) * .05 : 0;
    if (chance(W, fraud)) { x.fraud = 1; h.bad++; W._ev.push([c.id, 'bedrageri', { po: x.id, a: x.net + x.vat, lev: S.n, prod: PRODUCTS[x.pid].n }]); return; }
    if (chance(W, (1 - S.rel) * 1.3)) { K.addProc(W, 'deliver', K.days(W, between(W, 4, 11)), { cid: c.id, k: x.id, label: `Försenad: ${x.qty} ${PRODUCTS[x.pid].n}` }); return noteCo(W, c, `Leveransen från ${S.n} är försenad.`, 'warn'); } }
  let qty = x.qty; if (chance(W, (1 - S.q) * .3)) { const l = Math.max(1, R(qty * between(W, .04, .2))); qty = Math.max(1, qty - l); noteCo(W, c, `${x.qty - qty} av ${x.qty} ${PRODUCTS[x.pid].n} från ${S.n} var skadade. Kostnaden slås ut på resten.`, 'warn'); }
  if (x.pre) post(W, c, `Leverans från ${S.n}`, [[1460, x.net], [1480, -x.net]], 'följesedel'); else { post(W, c, `Leverantörsfaktura ${S.n}`, [[1460, x.net], [2641, x.vat], [2440, -x.net - x.vat]], 'faktura'); c.bills.push({ id: nid(W, 'f'), to: S.n, sid: x.sid, amt: x.net + x.vat, due: W.day + 30, t: PRODUCTS[x.pid].n }); }
  stock(c, x.pid, qty, x.net, clamp(S.q + between(W, -.06, .05), .3, .98)); h.n++; h.sum += x.net; c.po = c.po.filter(y => y !== x); noteCo(W, c, `${qty} ${PRODUCTS[x.pid].n} har kommit till lagret.`, 'good');
};
act.negoSupplier = (W, p, a) => { const c = co(W, p, a, 'trade'); need(own(SUPPLIERS, a.sid), 'Välj leverantör.'); const d = int(a.pct, 1, 25, 'Rabatten'); need(!K.procOf(W, 'nego', c.id, a.sid), 'Förhandling pågår redan.'); need(!(c.deals[a.sid]?.until > W.day), 'Ni har redan ett gällande avtal.'); K.addProc(W, 'nego', 'nego', { cid: c.id, k: a.sid, pct: d, label: `Prisförhandling med ${SUPPLIERS[a.sid].n}` }); };
on.nego = (W, q) => {
  const c = W.companies[q.cid]; if (c?.status !== 'active') return; const S = SUPPLIERS[q.k], h = c.sup[q.k] || { n: 0, sum: 0 }, power = 3 + h.n * 1.1 + Math.min(8, h.sum / 60000) + (c.rep - 50) / 12 + between(W, -3, 4);
  const got = q.pct <= power ? q.pct : power > 2 ? Math.floor(power * .7) : 0; if (!got) return noteCo(W, c, `${S.n} vill inte ge rabatt ännu. Handla mer först.`, 'warn'); c.deals[q.k] = { disc: got / 100, until: W.day + 120 }; noteCo(W, c, got === q.pct ? `${S.n} gick med på ${got} % rabatt i 120 dagar.` : `${S.n} sa nej till ${q.pct} % men ger ${got} % i 120 dagar.`, 'good');
};
// ---------- försäljningskanaler och priser ----------
act.channel = (W, p, a) => { const c = co(W, p, a, 'trade'); need(own(CHANNELS, a.ch), 'Välj kanal.'); if (c.channels[a.ch]) { delete c.channels[a.ch]; return; } const H = CHANNELS[a.ch]; if (H.setup) { pay(W, c, H.setup, 5420, `Uppstart ${H.n}`, { by: p.nick }); need(!K.procOf(W, 'shop', c.id, a.ch), 'Byggs redan.'); K.addProc(W, 'shop', 'shop', { cid: c.id, k: a.ch, label: `Bygger: ${H.n}` }); } else { K.hasBank(c); c.channels[a.ch] = { day: R(W.day) }; } };
on.shop = (W, q) => { const c = W.companies[q.cid]; if (c?.status === 'active') { c.channels[q.k] = { day: R(W.day) }; noteCo(W, c, `${CHANNELS[q.k].n} är öppen.`, 'good'); } };
export const canSell = (c, pid) => { const P = PRODUCTS[pid]; return P.t === 'raw' ? false : P.t === 'service' ? P.ind === c.industry : P.t === 'made' ? c.industry === 'tillverkning' : true; };
act.setPrice = (W, p, a) => {
  const c = co(W, p, a, 'trade'); need(own(PRODUCTS, a.pid) && canSell(c, a.pid), 'Den här varan passar inte er verksamhet.'); if (a.off) { delete c.offers[a.pid]; return; }
  need(c.tax.f === 2, 'Ni behöver godkänd F-skatt innan ni säljer.'); need(c.tax.vat === 2, 'Ni behöver momsregistrering innan ni säljer.'); K.hasBank(c); if (PRODUCTS[a.pid].t !== 'service') need(Object.keys(c.channels).length, 'Öppna en försäljningskanal först.');
  const pr = int(a.price, 1, PRODUCTS[a.pid].p * 4, 'Priset'); c.offers[a.pid] = { price: pr, sold: c.offers[a.pid]?.sold || 0, avg: c.offers[a.pid]?.avg || 0 };
};
act.openMarket = (W, p, a) => { const c = co(W, p, a, 'trade'); need(own(COUNTRIES, a.land) && !c.markets.includes(a.land), 'Välj ett nytt land.'); need(!K.procOf(W, 'market', c.id), 'En etablering pågår redan.'); need(c.hist.length >= 2, 'Bygg upp minst två månaders historik hemma först.'); pay(W, c, COUNTRIES[a.land].open, 6530, `Etablering i ${COUNTRIES[a.land].n}`, { by: p.nick }); K.addProc(W, 'market', 'market', { cid: c.id, k: a.land, label: `Etablering i ${COUNTRIES[a.land].n}` }); };
on.market = (W, q) => { const c = W.companies[q.cid]; if (c?.status !== 'active') return; if (!q.late && chance(W, .2)) { K.addProc(W, 'market', 'kompl', { cid: c.id, k: q.k, late: 1, label: 'Kompletterar tillstånd' }); return noteCo(W, c, `Myndigheterna i ${COUNTRIES[q.k].n} vill ha fler papper.`, 'warn'); } c.markets.push(q.k); noteCo(W, c, `${c.name} säljer nu i ${COUNTRIES[q.k].n}.`, 'good'); K.news(W, `${c.name} etablerar sig i ${COUNTRIES[q.k].n}.`, 'Företag'); };

export const visibility = c => (Object.keys(c.channels).reduce((a, k) => a + CHANNELS[k].vis, 0) || .0) * (.4 + c.brand / 55);
const reach = c => c.camps.reduce((a, m) => a + m.reach, 0);
const attract = (v, price, ref, q, rep) => v * Math.exp(-2.7 * (price / ref - 1)) * (.45 + q * .75) * (.5 + rep / 100);
// Den gemensamma marknaden: alla spelare och AI-företag delar på samma kunder
export function marketStep(W, dt) {
  const cos = Object.values(W.companies).filter(c => c.status === 'active' && !c.dorm && c.bank?.ok);
  for (const c of cos) { const k = caps(c); c.room = Math.min(k.pack * 3, (c.room || 0) + k.pack * dt); c.sroom = Math.min(k.serv * 3, (c.sroom || 0) + k.serv * dt); work(W, c, k, dt); }
  for (const pid in PRODUCTS) {
    const P = PRODUCTS[pid]; if (P.t === 'raw') continue; const S = []; let ai = 0;
    for (const c of cos) { const o = c.offers[pid]; if (!o) continue; const sv = P.t === 'service', i = c.inv[pid]; if (!sv && !(i?.q > 0)) { o.avg *= 1 - .05 * dt; continue; } S.push({ c, o, i, sv, foc: 1, v: (sv ? .045 * (.5 + c.brand / 45) : visibility(c)) * (1 + eff(c, 'saljare') * .12 + eff(c, 'utvecklare') * (sv ? 0 : .06)) + reach(c) * (sv ? 1 : .8) }); S.length && S.at(-1).c === c && (S.at(-1).v /= 1 + .11 * (Object.keys(c.offers).length - 1)); }
    for (const a of W.ai) { const o = a.offers[pid]; if (o) ai += attract(a.vis, o.price, P.p * W.macro.price, a.q, a.rep); }
    const base = P.d * W.macro.demand * W.cats[P.cat].dem * W.scale, ref = P.p * W.macro.price;
    const home = S.map(s => s.c.markets.includes('SE') ? attract(s.v, s.o.price, ref, s.sv ? .6 + s.c.rep / 300 : s.i.ql, s.c.rep) * boost(s.c, 'dem') : 0), tot = .55 + ai + home.reduce((a, b) => a + b, 0);
    for (const a of W.ai) { const o = a.offers[pid]; if (o) { const n = base * attract(a.vis, o.price, ref, a.q, a.rep) / tot * dt; a.m += n * (o.price - P.c * a.cost * W.cats[P.cat].cost * W.macro.price - P.f * .8); a.rv += n * o.price; } }
    S.forEach((s, x) => {
      let want = base * home[x] / tot * dt, exp = 0, shipX = 1;
      for (const k of s.c.markets) if (k !== 'SE') { const L = COUNTRIES[k], ab = attract(s.v * .5, s.o.price, ref * L.price * W.macro.fx[L.cur], s.sv ? .7 : s.i.ql, s.c.rep); const e = base * L.dem * ab / (1.5 + ab) * dt; exp += e; }
      const w = want + exp, room = s.sv ? s.c.sroom / (P.work || 1) : s.c.room, n = Math.min(K.sround(W, w), Math.floor(room), s.sv ? 1e9 : s.i.q); s.o.avg += (n / dt - s.o.avg) * Math.min(1, .08 * dt * 2); s.o.miss = w > room + 1; if (n <= 0) return;
      if (s.sv) s.c.sroom -= n * (P.work || 1); else s.c.room -= n; if (w > 0) shipX = 1 + exp / w * 1.3; sell(W, s.c, pid, n, s.o.price, w ? exp / w : 0, shipX);
    });
  }
}
function sell(W, c, pid, n, price, xs, shipX) {
  const P = PRODUCTS[pid], i = c.inv[pid], sv = P.t === 'service', q = sv ? .8 : i.ql, ret = Math.min(n, K.sround(W, n * P.r * (1.55 - q) * (1 + xs * .4))), net = n - ret, rev = net * price;
  const u = c.u ||= { rev: 0, srv: 0, vat: 0, n: 0, fee: 0, ship: 0, cogs: 0, dir: 0, at: W.day }; u.rev += rev; if (sv) u.srv += rev; u.vat += R(rev * (1 - xs) * VAT); u.n += net;
  if (!sv) { const fee = Object.keys(c.channels).reduce((a, k) => a + CHANNELS[k].fee * CHANNELS[k].vis, 0) / (Object.keys(c.channels).reduce((a, k) => a + CHANNELS[k].vis, 0) || 1); u.fee += R(rev * fee); u.ship += R((n + ret) * P.f * shipX * W.macro.energy); const out = n - Math.floor(ret / 2), v = out >= i.q ? i.v : R(i.v * out / i.q); i.q -= out; i.v -= v; u.cogs += v; }
  else if (P.c) u.dir += R(n * P.c * (P.cat === 'Tjänster' ? W.macro.energy : 1));
  c.offers[pid].sold += net; c.stats.sold += net; c.stats.returns += ret; c.brand = Math.min(100, c.brand + net * .0005 * (q > .6 ? 1 : .3)); c.rep = clamp(c.rep + n * (q - .7) * .012, 0, 100);
}
function work(W, c, k, dt) {
  // tillverkning
  const made = Object.keys(c.offers).filter(p => PRODUCTS[p].t === 'made'); if (made.length) { c.mroom = Math.min(k.make * 3, (c.mroom || 0) + k.make * dt); for (const pid of made) { const P = PRODUCTS[pid], r = c.inv[P.raw[0]], n = Math.min(Math.floor(c.mroom / made.length / P.work), r ? Math.floor(r.q / P.raw[1]) : 0, 400 - (c.inv[pid]?.q || 0)); if (n > 0) { const use = n * P.raw[1], v = use >= r.q ? r.v : R(r.v * use / r.q); r.q -= use; r.v -= v; stock(c, pid, n, v, clamp(.62 + r.ql * .2 + eff(c, 'tekniker') * .02, .4, .95)); c.mroom -= n * P.work; } } }
  // B2B-order
  for (const o of [...c.orders]) { const P = PRODUCTS[o.pid]; if (P.t === 'service') { const n = Math.min(o.qty - o.done, Math.floor(c.sroom / (P.work || 1))); o.done += n; c.sroom -= n * (P.work || 1); if (o.done >= o.qty) ship(W, c, o); } else if ((c.inv[o.pid]?.q || 0) >= o.qty) ship(W, c, o); if (c.orders.includes(o) && W.day > o.by && !o.w) { o.w = 1; c.rep -= 4; noteCo(W, c, `Ordern till ${o.cust} är försenad.`, 'bad'); } if (c.orders.includes(o) && W.day > o.by + 20) { c.orders = c.orders.filter(x => x !== o); c.rep -= 5; K.charge(W, c, R(o.qty * o.price * .05), 6990, `Vite till ${o.cust}`, { vat: false }); noteCo(W, c, `${o.cust} hävde ordern och krävde vite.`, 'bad'); } }
}
function ship(W, c, o) {
  const P = PRODUCTS[o.pid], net = o.qty * o.price, vat = R(net * VAT); K.flush(W, c); post(W, c, `Faktura till ${o.cust}: ${o.qty} ${P.n}`, [[1510, net + vat], [P.t === 'service' ? 3040 : 3001, -net], [2611, -vat]], 'kundfaktura');
  if (P.t !== 'service') { const i = c.inv[o.pid], v = o.qty >= i.q ? i.v : R(i.v * o.qty / i.q); i.q -= o.qty; i.v -= v; post(W, c, 'Kostnad sålda varor', [[4010, v], [1460, -v]], 'lager'); K.charge(W, c, R(o.qty * P.f * .35), 5710, `Frakt till ${o.cust}`); } else if (P.c) K.charge(W, c, o.qty * P.c, 4010, `Direkta kostnader ${o.cust}`);
  const r = K.rnd(W), [d, l] = { A: [.008, .05], B: [.04, .18], C: [.14, .33] }[o.cr]; c.recv.push({ id: nid(W, 'i'), to: o.cust, amt: net + vat, vat: 1, due: W.day + 30, out: r < d ? 'bad' : r < d + l ? 'late' : 'ok', ld: between(W, 5, 20) }); c.orders = c.orders.filter(x => x !== o); c.stats.b2b++; c.rep = Math.min(100, c.rep + 1.5); c.brand = Math.min(100, c.brand + .5); noteCo(W, c, `Ordern till ${o.cust} är levererad. Faktura på ${kr(net + vat)} skickad, 30 dagar.`, 'good');
}
export function makeLead(W, c, value, cust) { const ps = Object.keys(c.offers); if (!ps.length || c.leads.length > 5) return null; const pid = pick(W, ps), P = PRODUCTS[pid], price = R(Math.min(c.offers[pid].price, P.p * W.macro.price) * between(W, .74, .93)), v = value || between(W, 4000, 9000 + K.monthRev(c) * .5), l = { id: nid(W, 'g'), cust: cust || pick(W, CUSTOMERS), pid, qty: Math.max(3, R(v / price)), price, cr: pick(W, ['A', 'A', 'B', 'B', 'C']), exp: W.day + (W.mode === 'DEMO' ? 32 : 7) }; c.leads.push(l); noteCo(W, c, `${l.cust} vill köpa ${l.qty} ${P.n} för ${kr(l.qty * price)}.`, 'lead'); return l; }
export function leadStep(W, c, dt) { c.leads = c.leads.filter(l => l.exp > W.day || l.busy); const n = Object.keys(c.offers).length; if (n && c.stats.sold + c.stats.b2b > 5 && chance(W, (.016 + eff(c, 'saljare') * .028) * (c.rep / 50) * W.macro.demand * dt)) makeLead(W, c); }
act.lead = (W, p, a) => {
  const c = co(W, p, a, 'trade'), l = c.leads.find(l => l.id === a.id); need(l && !l.busy, 'Förfrågan är inte längre öppen.');
  if (a.what === 'no') { c.leads = c.leads.filter(x => x !== l); return; }
  if (a.what === 'nego') { const pr = int(a.price, 1, 1e7, 'Priset'); need(pr > l.price, 'Begär ett högre pris än kundens bud.'); need(!l.neg, 'Kunden har lagt sitt slutbud.'); l.busy = 1; K.addProc(W, 'b2b', 'b2b', { cid: c.id, k: l.id, price: pr, label: `Förhandling med ${l.cust}` }); return; }
  c.leads = c.leads.filter(x => x !== l); c.orders.push({ id: l.id, cust: l.cust, pid: l.pid, qty: l.qty, price: l.price, cr: l.cr, done: 0, by: W.day + 30 }); noteCo(W, c, `Order från ${l.cust} mottagen. Leverera inom 30 dagar.`, 'good');
};
on.b2b = (W, q) => { const c = W.companies[q.cid], l = c?.leads.find(l => l.id === q.k); if (!l) return; l.busy = 0; l.neg = 1; l.exp = W.day + 20; const up = q.price / l.price - 1, ok = clamp(.95 - up * 3.6 + (c.rep - 50) / 150 + eff(c, 'saljare') * .08, .03, .95); if (chance(W, ok)) { l.price = q.price; noteCo(W, c, `${l.cust} accepterade ${kr(q.price)} per styck.`, 'good'); } else if (chance(W, .55)) { l.price = R(l.price * (1 + up * .3)); noteCo(W, c, `${l.cust} möter upp till ${kr(l.price)} per styck. Det är slutbudet.`, 'warn'); } else { c.leads = c.leads.filter(x => x !== l); noteCo(W, c, `${l.cust} valde en annan leverantör.`, 'bad'); } };

// ---------- marknadsföring ----------
act.campaign = (W, p, a) => { const c = co(W, p, a, 'market'); need(own(CAMPAIGNS, a.type), 'Välj kampanj.'); const M = CAMPAIGNS[a.type], x = int(a.size || 1, 1, 10, 'Budgeten'); need(c.camps.length < 6, 'Ni har redan sex kampanjer igång.'); pay(W, c, M.c * x, 5910, `Kampanj: ${M.n}`, { by: p.nick }); const mk = eff(c, 'marknad'), fail = chance(W, M.risk * (mk ? .6 : 1)), same = c.camps.filter(m => m.type === a.type).length; c.camps.push({ id: nid(W, 'm'), type: a.type, cost: M.c * x, start: W.day, until: W.day + M.days, reach: M.reach * x ** .5 * (fail ? .12 : between(W, .75, 1.3)) * (1 + Math.min(.6, mk * .25)) / (1 + same * .6), brand: M.brand * x ** .55 * (fail ? .1 : 1), fail, base: c.stats.sold }); };
export function campStep(W, c, dt) { for (const m of [...c.camps]) { c.brand = Math.min(100, c.brand + m.brand * dt / (m.until - m.start) * (1 - c.brand / 115)); if (W.day >= m.until) { c.camps = c.camps.filter(x => x !== m); (c.campLog ||= []).unshift({ n: CAMPAIGNS[m.type].n, cost: m.cost, sold: c.stats.sold - m.base, fail: m.fail, day: R(W.day) }); if (c.campLog.length > 8) c.campLog.pop(); noteCo(W, c, m.fail ? `Kampanjen "${CAMPAIGNS[m.type].n}" floppade.` : `Kampanjen "${CAMPAIGNS[m.type].n}" är klar. ${c.stats.sold - m.base} sålda under perioden.`, m.fail ? 'warn' : 'good'); } } if (eff(c, 'marknad')) c.brand = Math.min(100, c.brand + eff(c, 'marknad') * .02 * dt * (1 - c.brand / 110)); }

// ---------- personal ----------
const person = (W, role) => { const skill = K.irnd(W, 30, 94), exp = K.irnd(W, 0, 18); return { id: nid(W, 's'), name: `${pick(W, FIRST)} ${pick(W, LAST)}`, role, skill, exp, w: R(ROLES[role].w * (.72 + skill / 210 + exp / 110) * W.macro.price / 100) * 100, mot: K.irnd(W, 60, 88), sick: 0, load: 50 }; };
act.recruit = (W, p, a) => { const c = co(W, p, a, 'staff'); need(own(ROLES, a.role), 'Välj roll.'); need(c.tax.emp === 2, 'Registrera er som arbetsgivare hos Skatteverket först.'); need(!K.procOf(W, 'recruit', c.id), 'En rekrytering pågår redan.'); need(c.staff.length < 60, 'Max 60 anställda i demon.'); pay(W, c, has(c, 'hr').length ? 1800 : 4000, 6990, `Rekrytering: ${ROLES[a.role].n}`, { by: p.nick }); K.addProc(W, 'recruit', 'recruit', { cid: c.id, k: a.role, label: `Rekryterar ${ROLES[a.role].n.toLowerCase()}` }); };
on.recruit = (W, q) => { const c = W.companies[q.cid]; if (c?.status !== 'active') return; c.cands = [0, 1, 2].map(() => person(W, q.k)); noteCo(W, c, `Tre kandidater vill jobba som ${ROLES[q.k].n.toLowerCase()}.`, 'good'); };
act.hire = (W, p, a) => { const c = co(W, p, a, 'staff'), s = c.cands?.find(s => s.id === a.id); if (a.id === 'none') { c.cands = null; return; } need(s, 'Kandidaten har tackat ja någon annanstans.'); let bid = a.wage ? int(a.wage, 15000, 300000, 'Lönen') : s.w; if (bid < s.w) { if (!chance(W, clamp(1 - (1 - bid / s.w) * 6, 0, 1))) { c.cands = c.cands.filter(x => x !== s); need(true); noteCo(W, c, `${s.name} tackade nej till ${kr(bid)}.`, 'warn'); return; } s.mot -= 6; } s.w = bid; s.since = R(W.day); c.staff.push(s); c.cands = null; noteCo(W, c, `${s.name} börjar som ${ROLES[s.role].n.toLowerCase()}.`, 'good'); };
act.staff = (W, p, a) => {
  const c = co(W, p, a, 'staff'), s = c.staff.find(s => s.id === a.id); need(s, 'Personen har slutat.');
  if (a.what === 'fire') { const n = R(s.w * (W.day - s.since < 30 ? .5 : 1)); need(K.avail(c) >= R(n * (1 + AG)), `Uppsägningslönen ${kr(n * (1 + AG))} måste finnas på kontot.`); post(W, c, `Uppsägningslön ${s.name}`, [[7010, n], [7510, R(n * AG)], [1930, -n - R(n * AG)]], 'avtal', p.nick); c.staff = c.staff.filter(x => x !== s); for (const x of c.staff) x.mot -= 4; }
  else if (a.what === 'raise') { const w = int(a.wage, s.w, s.w * 2, 'Lönen'); s.mot = Math.min(100, s.mot + (w / s.w - 1) * 220); s.w = w; } else if (a.what === 'train') { need(!(s.trained > W.day - 30), 'Har nyligen gått kurs.'); pay(W, c, 4500, 6990, `Utbildning ${s.name}`, { by: p.nick }); s.trained = W.day; s.skill = Math.min(99, s.skill + K.irnd(W, 4, 9)); s.mot = Math.min(100, s.mot + 5); } else need(false, 'Okänt val.');
};
export const AUTO = { tax: ['ekonom', 'Skattedeklarationer'], bills: ['ekonom', 'Betala fakturor'], receipts: ['ekonom', 'Kontera kvitton'], reorder: ['logistiker', 'Beställa varor när lagret tar slut'], leads: ['saljare', 'Ta emot bra företagsorder'], events: ['chef', 'Hantera vardagshändelser'] };
act.auto = (W, p, a) => { const c = co(W, p, a, 'staff'); need(own(AUTO, a.k), 'Okänt.'); need(!a.on || c.staff.some(s => s.role === AUTO[a.k][0]), `Kräver en ${ROLES[AUTO[a.k][0]].n.toLowerCase()}.`); c.auto[a.k] = !!a.on; };
export function staffStep(W, c, dt) {
  const chef = eff(c, 'chef'), hr = has(c, 'hr').length; for (const k in c.auto) if (c.auto[k] && !c.staff.some(s => s.role === AUTO[k][0])) { c.auto[k] = false; noteCo(W, c, `Delegeringen "${AUTO[k][1]}" stoppades eftersom ingen ansvarig finns kvar.`, 'warn'); }
  const k = caps(c), load = Object.values(c.offers).reduce((a, o) => a + o.avg, 0) / Math.max(1, k.pack + k.serv);
  for (const s of [...c.staff]) { s.load = clamp(R(35 + load * 60), 10, 120); const target = 62 + Math.min(18, chef * 12) + hr * 4 - Math.max(0, s.load - 85) * .7; s.mot = clamp(s.mot + (target - s.mot) * .012 * dt, 0, 100); s.skill = Math.min(99, s.skill + .01 * dt); if (s.sick) { if (W.day >= s.sick) { s.sick = 0; } continue; } if (chance(W, .0016 * dt)) { s.sick = W.day + between(W, 3, 14); noteCo(W, c, `${s.name} är sjuk.`, 'warn'); } if (s.mot < 32 && chance(W, .03 * dt * (hr ? .5 : 1))) { c.staff = c.staff.filter(x => x !== s); noteCo(W, c, `${s.name} har sagt upp sig.`, 'bad'); } }
  if (c.auto.receipts && c.kvitton.length) for (const q of c.kvitton.splice(0)) post(W, c, q.t, [[q.right, q.amt], [2999, -q.amt]], 'kvitto', 'Ekonom');
  if (c.auto.leads) for (const l of [...c.leads]) if (!l.busy && l.cr !== 'C' && (PRODUCTS[l.pid].t === 'service' ? l.qty < k.serv * 20 : (c.inv[l.pid]?.q || 0) >= l.qty)) { c.leads = c.leads.filter(x => x !== l); c.orders.push({ id: l.id, cust: l.cust, pid: l.pid, qty: l.qty, price: l.price, cr: l.cr, done: 0, by: W.day + 30 }); }
  if (c.auto.reorder && W.day - (c.lastRe || 0) > 2) { c.lastRe = W.day; for (const pid in c.offers) { const P = PRODUCTS[pid], it = P.t === 'made' ? P.raw[0] : P.t === 'good' ? pid : null, sid = it && c.lastSup?.[it]; if (!sid || c.po.some(x => x.pid === it)) continue; const rate = P.t === 'made' ? Math.max(c.offers[pid].avg, .5) * P.raw[1] : c.offers[pid].avg; if ((c.inv[it]?.q || 0) > rate * 14 + 2) continue; const S = SUPPLIERS[sid], un = quote(W, c, sid, it, 10).unit, qty = Math.max(Math.ceil(S.min / un * 1.03), R(rate * 30)); const q = quote(W, c, sid, it, qty); if (q.net > K.avail(c) * .55 && S.terms === 'pre') continue; try { buy(W, c, sid, it, qty, 'Logistikansvarig'); } catch (e) { if (!(e instanceof K.GameError)) throw e; } } }
}
