// Företag: bildande, ägare, roller, omröstningar, kapital, försäljning av andelar, konkurs.
import { FEES, MIN_AB, CORP_TAX, EF_TAX } from './config.js';
import { INDUSTRIES, CITIES, SUPPLIERS, PRODUCTS, FIRST, LAST } from './data.js';
import * as K from './core.js';
import { pxOf, dropFor } from './real.js';
const { act, on, major, need, C, P, co, post, note, noteCo, news, audit, kr, R, nid, text, int, own } = K;
export const FORMS = { EF: 'Enskild firma', HB: 'Handelsbolag', AB: 'Aktiebolag' };

export function blank(W, o) {
  return { id: nid(W, 'c'), name: '', form: 'AB', industry: 'ehandel', desc: '', seat: 'Stockholm', status: 'forming', owners: {}, members: {}, born: W.day, escrow: 0, case: null, bank: null,
    tax: { f: 0, vat: 0, emp: 0 }, acc: {}, vn: 0, last: [], mon: { rev: 0, cost: 0 }, hist: [], u: null, inv: {}, offers: {}, channels: {}, markets: ['SE'], staff: [], cands: null, camps: [], brand: 3, rep: 50,
    bills: [], recv: [], loans: [], loanOffers: [], credit: null, leases: [], decls: [], reports: [], kvitton: [], orders: [], leads: [], po: [], deals: {}, sup: {}, ev: [], evAt: 0, evHist: {}, chain: [], boosts: [], auto: {}, votes: [], agreement: null,
    bad: 0, props: [], ipo: null, sym: null, stats: { sold: 0, returns: 0, b2b: 0 }, holdings: {}, resv: 0, ownerShare: 1, ...o };
}
const memberCount = c => Object.keys(c.members).length;
export const nameTaken = (W, n) => Object.values(W.companies).some(c => c.name.toLowerCase() === n.toLowerCase() && c.status !== 'konkurs' && c.status !== 'avslutat') || W.ai.some(a => a.name.toLowerCase() === n.toLowerCase());

// Namnjämförelse: samma namn utan AB, mellanslag och skiljetecken räknas som upptaget
const norm = n => n.toLowerCase().replace(/\b(ab|aktiebolag|handelsbolag|hb)\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const dist = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, r[j] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = q; } return r[b.length]; };
export function nameState(W, name, form, self) {
  const n = norm(name), all = [...Object.values(W.companies).filter(c => c !== self && !['konkurs', 'avslutat', 'sålt'].includes(c.status)).map(c => c.name), ...W.ai.map(a => a.name), ...Object.values(W.stocks).map(s => s.name)];
  if (form === 'AB' && !/(^|\s)(ab|aktiebolag)(\s|$)/i.test(name)) return { ok: false, t: 'Namnet på ett aktiebolag måste innehålla ordet aktiebolag eller förkortningen AB.' };
  if (n.length < 3) return { ok: false, t: 'Namnet är för kort för att kunna skilja sig från andra.' }; if (/^(sverige|svenska?|handel|firma|f[öo]retag|bolag)$/.test(n)) return { ok: false, t: 'Namnet är för allmänt. Det behöver kunna skiljas från andra företag.' };
  const same = all.find(x => norm(x) === n); if (same) return { ok: false, t: `Namnet kan förväxlas med ${same}, som redan är registrerat.` }; const near = n.length > 4 && all.find(x => Math.abs(norm(x).length - n.length) < 2 && dist(norm(x), n) === 1); return near ? { ok: true, near, t: `Namnet liknar ${near}. Handläggaren kan komma att begära ett annat namn.` } : { ok: true, t: 'Inget hinder hittades i registret.' };
}
act.checkName = (W, p, a) => nameState(W, text(a.name, 2, 40, 'Företagsnamnet'), a.form);
act.createCompany = (W, p, a) => {
  const name = text(a.name, 2, 40, 'Företagsnamnet'), form = a.form; need(own(FEES, form), 'Välj bolagsform.'); need(own(INDUSTRIES, a.industry), 'Välj bransch.');
  need(!nameTaken(W, name), 'Det företagsnamnet är upptaget.'); need(own(CITIES, a.seat), 'Välj säte.');
  need(Object.values(W.companies).filter(c => c.members[p.id] && c.status === 'forming').length < 3, 'Du har redan flera registreringar på gång.');
  const partners = (a.partners || []).slice(0, 5).map(x => ({ p: K.byNick(W, x.nick), pct: int(x.pct, 1, 99, 'Ägarandelen'), role: own(K.MEMBER_ROLES, x.role) ? x.role : 'agare', cap: int(x.capital || 0, 0, 1e9, 'Kapitalinsatsen') }));
  need(new Set(partners.map(x => x.p.id)).size === partners.length && !partners.some(x => x.p.id === p.id), 'Varje medgrundare kan bara anges en gång.');
  const capital = int(a.capital, 0, 1e12, 'Startkapitalet'), rest = 100 - partners.reduce((s, x) => s + x.pct, 0);
  need(rest >= 1, 'Ägarandelarna överstiger 100 procent.');
  need(form !== 'EF' || !partners.length, 'En enskild firma har bara en ägare. Välj handelsbolag eller aktiebolag.');
  const mother = a.ownerCid ? C(W, a.ownerCid) : null;
  need(form !== 'HB' || partners.length || mother, 'Ett handelsbolag behöver minst två ägare. Lägg till en medgrundare.');
  const sum = capital + partners.reduce((s, x) => s + x.cap, 0);
  need(form !== 'AB' || sum >= MIN_AB, `Ett aktiebolag kräver minst ${kr(MIN_AB)} i aktiekapital.`);
  const F = a.formal ? { dep: text(a.formal.dep, 0, 60, 'Suppleantens namn'), sign: ['ensam', 'tillsammans'].includes(a.formal.sign) ? a.formal.sign : 'ensam', year: '0101–1231', day: R(W.day), shares: 1000 } : null;
  if (F) { const ns = nameState(W, name, form); need(ns.ok, ns.t); need(a.signed === true, 'Ansökan måste skrivas under.'); if (form === 'AB') { need(a.bank === 'nordvik' || a.bank === 'malar' || a.bank === 'fjord' || a.bank === 'eken', 'Välj vilken bank som ska utfärda bankintyget.'); need(F.dep.length >= 2, 'En styrelse med färre än tre ledamöter måste ha minst en suppleant.'); } }
  const fee = FEES[form];
  if (mother) { need(K.can(W, p.id, mother, 'vd'), 'Du kan inte företräda moderbolaget.'); need(mother.status === 'active' && form === 'AB', 'Dotterbolag måste vara aktiebolag och moderbolaget aktivt.'); need(K.avail(mother) >= capital + fee, 'Moderbolaget har inte råd.'); post(W, mother, `Bildande av ${name}`, [[1350, capital], [6990, fee], [1930, -capital - fee]], 'avtal', p.nick); }
  else { need(p.cash >= capital + fee, `Du behöver ${kr(capital + fee)} privat (inklusive avgift ${kr(fee)}). Du har ${kr(p.cash)}.`); p.cash -= capital + fee; }
  const c = blank(W, { name, form, industry: a.industry, desc: text(a.desc, 0, 300, 'Beskrivningen'), seat: a.seat, escrow: capital });
  W.companies[c.id] = c;
  c.formal = F; c.capital = sum; if (F && form === 'AB') c.wantBank = a.bank;
  const T = 1000; c.owners[mother ? 'c:' + mother.id : 'p:' + p.id] = rest * T / 100;
  c.members[p.id] = { role: 'vd', board: true, sign: true, salary: 0 };
  c.founders = { [p.id]: mother ? 0 : capital }; c.motherCap = mother ? { id: mother.id, n: capital } : null; c.parentCost = mother ? capital : 0; c.fee = fee;
  if (a.agreement && partners.length) c.agreement = { consent: !!a.agreement.consent, text: text(a.agreement.text, 0, 400, 'Avtalstexten') };
  for (const x of partners) makeOffer(W, { kind: 'found', from: p.id, to: x.p.id, cid: c.id, pct: x.pct, role: x.role, cap: x.cap });
  audit(W, p.nick, `Bildar ${name} (${form})`);
  if (!partners.length) submit(W, c); else noteCo(W, c, `${name}: väntar på svar från ${partners.length} medgrundare.`);
  return { cid: c.id };
};
function submit(W, c) {
  if (c.formal && c.form === 'EF') { c.status = 'active'; c.born = W.day; K.letter(W, c, 'sv', 'Välkommen som företagare', `Din enskilda firma ${c.name} har startat. En enskild firma behöver inte registreras hos Bolagsverket. Gör en företagsregistrering här för F-skatt och moms innan du börjar sälja.`); return noteCo(W, c, `${c.name} har startat. Nästa steg: företagsregistrering hos Skatteverket.`, 'good'); }
  if (c.wantBank && !c.cert) { K.addProc(W, 'intyg', 'bank', { cid: c.id, label: `Bankintyg för ${c.name}` }); return noteCo(W, c, 'Aktiekapitalet är insatt. Banken utfärdar ett bankintyg.'); }
  if (c.formal) K.letter(W, c, 'bv', 'Vi har tagit emot din ansökan', `Ansökan om att registrera ${c.name} har kommit in och avgiften är betald. Du får ett nytt brev när ärendet är klart eller om något saknas.`);
  c.case = { st: 'inskickad', nr: `${1000 + W.seq}/${26 + Math.floor(W.day / 360)}`, log: [{ day: R(W.day), t: 'Ansökan om registrering mottagen.' }], ask: null };
  addReg(W, c); noteCo(W, c, `${c.name}: registreringen är inskickad till Bolagsverket (simulerat).`);
}
const addReg = (W, c, d = 'reg') => K.addProc(W, 'reg', d, { cid: c.id, label: `Registrering av ${c.name}` });
on.intyg = (W, q) => { const c = W.companies[q.cid]; if (c?.status !== 'forming') return; c.cert = { day: R(W.day), bank: c.wantBank }; noteCo(W, c, 'Bankintyget är klart och skickat till Bolagsverket.', 'good'); submit(W, c); };
const ASKS = { name: 'Företagsnamnet är för likt ett annat registrerat namn. Ange ett nytt namn.', firma: 'Det framgår inte vem som får teckna firman. Förklara med en mening.', desc: 'Verksamhetsbeskrivningen är för allmän. Beskriv med minst 20 tecken vad företaget ska göra.', intyg: 'Intyg om insatt kapital saknas. Bifoga bankintyget.', styrelse: 'Uppgift om styrelsesuppleant saknas. Ange namn på suppleant.' };
on.reg = (W, q) => {
  const c = W.companies[q.cid]; if (!c || c.status !== 'forming') return;
  const k = c.case, log = t => k.log.push({ day: R(W.day), t });
  if (!k.tried) { k.tried = 1; const ask = c.desc.length < 20 ? 'desc' : c.formal ? (nameState(W, c.name, c.form, c).near ? 'name' : K.chance(W, .15) ? 'firma' : null) : K.chance(W, .22) ? (c.form === 'AB' ? K.pick(W, ['intyg', 'styrelse']) : null) : null;
    if (ask) { k.st = 'komplettering'; k.ask = ask; k.askText = ASKS[ask]; log('Begäran om komplettering: ' + ASKS[ask]); if (c.formal) K.letter(W, c, 'bv', 'Komplettera din ansökan', ASKS[ask] + ' Svara i ärendet. Svarar du inte kan ansökan avskrivas.'); return noteCo(W, c, `${c.name}: Bolagsverket begär komplettering.`, 'warn'); }
    if (K.chance(W, .1)) { log('Handläggningen tar längre tid än väntat.'); k.st = 'försenad'; noteCo(W, c, `${c.name}: handläggningen är försenad.`); return addReg(W, c, 'kompl'); } }
  k.st = 'godkänd'; log('Företaget är registrerat.'); c.status = 'active'; c.born = W.day; c.orgnr = `55${9000 + W.seq % 1000}-${1000 + K.irnd(W, 0, 8999)}`;
  if (c.formal) { K.letter(W, c, 'bv', 'Företaget är registrerat', `${c.name} är registrerat med organisationsnummer ${c.orgnr}. Registreringsbeviset finns bland dina handlingar. Anmäl verklig huvudman inom fyra veckor.`); c.vh = { due: W.day + 28, done: 0 }; }
  if (c.cert) { c.bank = { id: c.cert.bank, ok: false }; on.bank(W, { cid: c.id, late: 1 }); }
  noteCo(W, c, `${c.name} är registrerat. Nästa steg: ${c.cert ? 'företagsregistrering hos Skatteverket' : 'öppna företagskonto'}.`, 'good'); news(W, `${c.name} har registrerats i ${c.seat}.`, 'Företag');
};
act.answerCase = (W, p, a) => {
  const c = co(W, p, a, 'vd', { active: false }), k = c.case; need(k?.st === 'komplettering', 'Det finns inget att komplettera.');
  const t = text(a.text, k.ask === 'desc' ? 20 : 2, 300, 'Svaret'); if (k.ask === 'desc') c.desc = t; if (k.ask === 'name') { need(t.length <= 40, 'Högst 40 tecken.'); const ns = nameState(W, t, c.form, c); need(ns.ok && !ns.near, ns.t); c.name = t; }
  k.log.push({ day: R(W.day), t: 'Komplettering inskickad: ' + t.slice(0, 80) }); k.st = 'granskas'; k.ask = null; addReg(W, c, 'kompl');
};
// Verklig huvudman: alla fysiska personer som äger eller kontrollerar mer än 25 procent
export function beneficial(W, c, f = 1, out = {}, depth = 0) { const T = K.totalShares(c); for (const [h, n] of Object.entries(c.owners)) { const s = f * n / T; if (h[0] === 'p' && h !== 'public') out[h.slice(2)] = (out[h.slice(2)] || 0) + s; else if (h[0] === 'c' && depth < 5 && W.companies[h.slice(2)]) beneficial(W, W.companies[h.slice(2)], s, out, depth + 1); } return out; }
act.reportOwners = (W, p, a) => {
  const c = co(W, p, a, 'vd'); need(c.vh && !c.vh.done, 'Anmälan är redan gjord.'); K.hasBank(c); const right = Object.entries(beneficial(W, c)).filter(([, s]) => s > .25).map(([id]) => id).sort(), got = [...new Set(Array.isArray(a.ids) ? a.ids.map(String) : [])].sort();
  if (right.join() !== got.join()) { c.vh.bad = (c.vh.bad || 0) + 1; K.letter(W, c, 'bv', 'Anmälan om verklig huvudman stämmer inte', 'Uppgifterna stämmer inte med aktieboken. Alla som äger eller kontrollerar mer än 25 procent ska anmälas, och ingen annan. Gör om anmälan.'); return { ok: false }; }
  K.pay(W, c, 250, 6990, 'Anmälan av verklig huvudman', { vat: false, ref: 'kvitto', by: p.nick }); c.vh.done = 1; c.vh.ids = got; K.letter(W, c, 'bv', 'Verklig huvudman är registrerad', got.length ? `Registrerade: ${got.map(id => W.players[id]?.nick).join(', ')}.` : 'Företaget har anmält att det saknar verklig huvudman.'); return { ok: true };
};
act.cancelCompany = (W, p, a) => { const c = co(W, p, a, 'vd', { active: false }); need(c.status === 'forming', 'Företaget är redan registrerat.'); dissolve(W, c, 'Registreringen återkallades.'); };
function dissolve(W, c, why) {
  for (const [pid, n] of Object.entries(c.founders)) if (W.players[pid]) { W.players[pid].cash += n; note(W, pid, `${c.name}: ${why} Insatsen är återbetald.`, 'warn'); }
  if (c.motherCap && W.companies[c.motherCap.id]?.status === 'active') { const m = W.companies[c.motherCap.id]; post(W, m, `Återkallat bolag ${c.name}`, [[1930, c.motherCap.n], [1350, -c.motherCap.n]], 'rättelse'); }
  W.procs = W.procs.filter(q => q.cid !== c.id); W.offers = W.offers.filter(o => o.cid !== c.id); delete W.companies[c.id];
}

// ---------- erbjudanden mellan spelare ----------
export function makeOffer(W, o) {
  need(W.offers.filter(x => x.from === o.from).length < 20, 'Du har för många öppna erbjudanden.');
  const x = { id: nid(W, 'o'), day: W.day, exp: W.day + (W.mode === 'DEMO' ? 90 : 14), ...o }; W.offers.push(x);
  note(W, o.to, `Nytt förslag från ${W.players[o.from].nick}: ${offerText(W, x)}`, 'offer'); return x;
}
export const offerText = (W, o) => {
  const c = W.companies[o.cid], n = c?.name ?? 'ett företag';
  if (o.kind === 'found') return `Bli medgrundare i ${n} med ${o.pct} % för ${kr(o.cap)}`;
  if (o.kind === 'shares') return `Köp ${(o.n / K.totalShares(c) * 100).toFixed(1)} % av ${n} för ${kr(o.price)}`;
  if (o.kind === 'buyshares') return `Vill köpa ${(o.n / K.totalShares(c) * 100).toFixed(1)} % av ${n} för ${kr(o.price)}`;
  if (o.kind === 'invest') return `Vill investera ${kr(o.price)} för ${o.pct} % i nya andelar i ${n}`;
  if (o.kind === 'goods') return `${n} säljer ${o.qty} st ${PRODUCTS[o.pid].n} för ${kr(o.price)} exkl. moms`;
  return 'Förslag';
};
act.propose = (W, p, a) => {
  const to = K.byNick(W, a.nick); need(to.id !== p.id, 'Du kan inte skicka förslag till dig själv.');
  const c = C(W, a.cid), T = K.totalShares(c); need(c.status === 'active', 'Företaget är inte aktivt.');
  const price = int(a.price, 0, 1e12, 'Priset');
  if (a.kind === 'shares') { need(!c.sym, 'Noterade aktier säljs på börsen.'); const pct = Number(a.pct); need(pct > 0 && pct <= 100, 'Ange en andel mellan 0 och 100 procent.'); const n = R(T * pct / 100), h = 'p:' + p.id; need(n > 0 && (c.owners[h] || 0) >= n, 'Du äger inte så mycket privat.'); makeOffer(W, { kind: 'shares', from: p.id, to: to.id, cid: c.id, n, price }); }
  else if (a.kind === 'buyshares') { need(!c.sym, 'Noterade aktier köps på börsen.'); const pct = Number(a.pct); need(pct > 0 && pct <= 100, 'Ange en andel.'); const n = R(T * pct / 100); need((c.owners['p:' + to.id] || 0) >= n && n > 0, `${to.nick} äger inte så mycket.`); makeOffer(W, { kind: 'buyshares', from: p.id, to: to.id, cid: c.id, n, price }); }
  else if (a.kind === 'invest') { need(!c.sym && c.form === 'AB', 'Nyemission kräver ett onoterat aktiebolag.'); need(c.members[to.id]?.role === 'vd', `${to.nick} är inte VD i ${c.name}.`); const pct = int(a.pct, 1, 90, 'Andelen'); need(price >= 1000, 'Minst 1 000 kr.'); makeOffer(W, { kind: 'invest', from: p.id, to: to.id, cid: c.id, pct, price }); }
  else if (a.kind === 'goods') { need(K.can(W, p.id, c, 'trade'), 'Ingen behörighet.'); need(own(PRODUCTS, a.pid) && c.inv[a.pid]?.q >= 1, 'Varan finns inte i lager.'); const qty = int(a.qty, 1, c.inv[a.pid].q, 'Antalet'); need(price <= qty * (PRODUCTS[a.pid].p || PRODUCTS[a.pid].c * 2), 'Priset är högre än varans normala butikspris.'); makeOffer(W, { kind: 'goods', from: p.id, to: to.id, cid: c.id, pid: a.pid, qty, price }); }
  else need(false, 'Okänd typ av förslag.');
  audit(W, p.nick, `Förslag ${a.kind} till ${to.nick}`);
};
act.cancelOffer = (W, p, a) => { const o = W.offers.find(o => o.id === a.id && o.from === p.id); need(o && o.kind !== 'found', 'Erbjudandet finns inte kvar.'); W.offers = W.offers.filter(x => x !== o); };
act.counterOffer = (W, p, a) => {
  const o = W.offers.find(o => o.id === a.id && o.to === p.id); need(o && o.kind !== 'found', 'Det här förslaget går inte att motbjuda.'); const price = int(a.price, 1, 1e12, 'Priset'), c = C(W, o.cid);
  W.offers = W.offers.filter(x => x !== o);
  if (o.kind === 'shares') makeOffer(W, { ...o, id: nid(W, 'o'), kind: 'buyshares', from: o.to, to: o.from, price, exp: W.day + 90 });
  else if (o.kind === 'buyshares') makeOffer(W, { ...o, id: nid(W, 'o'), kind: 'shares', from: o.to, to: o.from, price, exp: W.day + 90 });
  else { note(W, o.from, `${p.nick} vill ha ${kr(price)} i stället för ${kr(o.price)} (${c.name}). Skicka ett nytt förslag om det passar.`, 'offer'); }
};
act.answerOffer = (W, p, a) => {
  const o = W.offers.find(o => o.id === a.id && o.to === p.id); need(o, 'Förslaget finns inte kvar.'); const c = C(W, o.cid), from = P(W, o.from);
  const done = () => { W.offers = W.offers.filter(x => x !== o); };
  if (!a.yes) { done(); note(W, from.id, `${p.nick} tackade nej: ${offerText(W, o)}`, 'warn'); if (o.kind === 'found') dissolve(W, c, `${p.nick} tackade nej.`); return; }
  if (o.kind === 'found') {
    need(p.cash >= o.cap, `Du behöver ${kr(o.cap)} privat.`); p.cash -= o.cap; c.escrow += o.cap; c.founders[p.id] = o.cap; c.owners['p:' + p.id] = o.pct * 10; c.members[p.id] = { role: o.role, board: true, sign: o.role === 'vd', salary: 0 };
    done(); note(W, from.id, `${p.nick} är nu medgrundare i ${c.name}.`, 'good'); if (!W.offers.some(x => x.kind === 'found' && x.cid === c.id)) submit(W, c); return;
  }
  need(c.status === 'active', 'Företaget är inte längre aktivt.');
  if (o.kind === 'shares' || o.kind === 'buyshares') { const [s, b] = o.kind === 'shares' ? [from, p] : [p, from]; need(!c.sym, 'Bolaget är numera noterat.'); need(b.cash >= o.price, `${b.nick} har inte tillräckligt med privata pengar.`); need((c.owners['p:' + s.id] || 0) >= o.n, 'Säljaren äger inte längre andelarna.'); moveShares(W, c, 'p:' + s.id, 'p:' + b.id, o.n, o.price); }
  else if (o.kind === 'invest') { need(K.can(W, p.id, c, 'vd'), 'Bara VD kan svara.'); need(from.cash >= o.price, `${from.nick} har inte pengarna.`); decide(W, p.id, c, 'invest', { inv: from.id, price: o.price, pct: o.pct }); }
  else if (o.kind === 'goods') {
    const b = C(W, a.cid); need(K.can(W, p.id, b, 'trade') && b.status === 'active', 'Välj ett företag du får handla för.'); need(b.id !== c.id, 'Samma företag.'); K.hasBank(b); K.hasBank(c);
    need(c.inv[o.pid]?.q >= o.qty, 'Säljaren har inte varorna kvar.'); const vat = R(o.price * .25); need(K.avail(b) >= o.price + vat, `${b.name} har inte råd (${kr(o.price + vat)} inkl. moms).`);
    const i = c.inv[o.pid], cost = R(i.v * o.qty / i.q);
    post(W, c, `Försäljning till ${b.name}`, [[1930, o.price + vat], [3001, -o.price], [2611, -vat]], 'faktura', from.nick); post(W, c, 'Kostnad sålda varor', [[4010, cost], [1460, -cost]], 'lager'); i.q -= o.qty; i.v -= cost; c.mon.xfer = (c.mon.xfer || 0) + o.price - cost; c.mon.xrev = (c.mon.xrev || 0) + o.price;
    post(W, b, `Inköp från ${c.name}`, [[1460, o.price], [2641, vat], [1930, -o.price - vat]], 'faktura', p.nick); stock(b, o.pid, o.qty, o.price, i.ql);
  }
  done(); note(W, from.id, `${p.nick} accepterade: ${offerText(W, o)}`, 'good'); audit(W, p.nick, `Accepterade ${o.kind}`);
};
export function stock(c, pid, q, v, ql) { const i = c.inv[pid] ||= { q: 0, v: 0, ql }; i.ql = i.q + q > 0 ? (i.ql * i.q + ql * q) / (i.q + q) : ql; i.q += q; i.v += v; }
export function setMember(W, c, h) { if (h[0] !== 'p') return; const pid = h.slice(2); if ((c.owners[h] || 0) > 0) c.members[pid] ||= { role: 'agare', board: false, sign: false, salary: 0 }; else { delete c.owners[h]; if (c.members[pid]) delete c.members[pid]; } }
export function moveShares(W, c, from, to, n, price) {
  const s = W.players[from.slice(2)], b = W.players[to.slice(2)], frac = n / (c.owners[from] || 1);
  const basis = R((s.basis[c.id] || 0) * frac); s.basis[c.id] = (s.basis[c.id] || 0) - basis;
  const gain = price - basis, tax = gain > 0 ? R(gain * .25) : 0;
  b.cash -= price; s.cash += price - tax; s.realized += gain - tax; b.basis[c.id] = (b.basis[c.id] || 0) + price;
  const soleVd = c.members[s.id]?.role === 'vd' && n >= c.owners[from];
  c.owners[from] -= n; c.owners[to] = (c.owners[to] || 0) + n; setMember(W, c, from); setMember(W, c, to);
  if (soleVd || !Object.values(c.members).some(m => m.role === 'vd')) Object.assign(c.members[b.id], { role: 'vd', board: true, sign: true });
  news(W, `Ägarförändring i ${c.name}: ${b.nick} tar över ${(n / K.totalShares(c) * 100).toFixed(0)} %.`, 'Företag'); if (tax) note(W, s.id, `Kapitalvinstskatt ${kr(tax)} drogs vid försäljningen.`);
}

// ---------- stora beslut ----------
export const MAJOR = { dividend: 'Utdelning', invest: 'Nyemission till investerare', role: 'Ändra roll', liquidate: 'Avveckla företaget', konkurs: 'Ansöka om konkurs', ipo: 'Starta börsnotering', merge: 'Fusionera dotterbolag', sell: 'Sälj hela företaget', publ: 'Bli publikt aktiebolag', consent: 'Ändra aktieägaravtal' };
export function decide(W, pid, c, type, args) {
  const vs = K.voters(W, c), w = K.weight(W, pid, c);
  const consent = c.agreement?.consent && !c.sym, sole = vs.length <= 1;
  if (sole ? w > .5 || (c.sym && w > .3) : w > .5 && !consent) return major[type](W, c, args, pid);
  need(w > 0, 'Bara ägare kan föreslå det här.'); need(c.votes.length < 5, 'Det pågår redan flera omröstningar.');
  const v = { id: nid(W, 'r'), type, args, by: pid, yes: [pid], no: [], exp: W.day + (W.mode === 'DEMO' ? 60 : 7), info: voteInfo(W, type, args) }; c.votes.push(v);
  noteCo(W, c, `${c.name}: omröstning om ${MAJOR[type].toLowerCase()} – ${v.info}`, 'vote'); return { vote: true };
}
const voteInfo = (W, t, a) => t === 'dividend' ? kr(a.amount) : t === 'invest' ? `${W.players[a.inv]?.nick ?? 'AI-investerare'} betalar ${kr(a.price)} för ${a.pct} %` : t === 'role' ? `${W.players[a.pid]?.nick}: ${K.MEMBER_ROLES[a.role]}` : t === 'consent' ? (a.on ? 'kräv enighet' : 'majoritet räcker') : t === 'sell' ? kr(a.price) : 'förslag';
act.vote = (W, p, a) => {
  const c = C(W, a.cid), v = c.votes.find(v => v.id === a.id); need(v, 'Omröstningen är avslutad.'); need(K.weight(W, p.id, c) > 0, 'Du har ingen rösträtt.');
  v.yes = v.yes.filter(x => x !== p.id); v.no = v.no.filter(x => x !== p.id); (a.yes ? v.yes : v.no).push(p.id);
  const sum = l => l.reduce((s, x) => s + K.weight(W, x, c), 0), all = K.voters(W, c), consent = c.agreement?.consent;
  if (consent ? all.every(x => v.yes.includes(x)) : sum(v.yes) > .5) { c.votes = c.votes.filter(x => x !== v); major[v.type](W, c, v.args, v.by); noteCo(W, c, `${c.name}: beslutet om ${MAJOR[v.type].toLowerCase()} gick igenom.`, 'good'); }
  else if (consent ? v.no.length : sum(v.no) >= .5) { c.votes = c.votes.filter(x => x !== v); noteCo(W, c, `${c.name}: förslaget om ${MAJOR[v.type].toLowerCase()} röstades ned.`, 'warn'); }
};
act.decide = (W, p, a) => {
  const c = C(W, a.cid); need(c.status === 'active', 'Företaget är inte aktivt.'); need(own(major, a.type) && ['dividend', 'role', 'liquidate', 'konkurs', 'ipo', 'merge', 'consent', 'publ'].includes(a.type), 'Okänt beslut.'); need(K.weight(W, p.id, c) > 0 || K.can(W, p.id, c, 'vd'), 'Ingen behörighet.');
  let x = {};
  if (a.type === 'dividend') x = { amount: int(a.amount, 1, 1e12) };
  if (a.type === 'role') { const q = K.byNick(W, a.nick); need(c.members[q.id], 'Personen är inte med i företaget.'); need(own(K.MEMBER_ROLES, a.role), 'Välj roll.'); x = { pid: q.id, role: a.role, board: !!a.board, salary: int(a.salary || 0, 0, 500000, 'Lönen') }; }
  if (a.type === 'merge') x = { target: String(a.target) };
  if (a.type === 'consent') x = { on: !!a.on, text: text(a.text, 0, 400, 'Avtalstexten') };
  audit(W, p.nick, `Beslut ${a.type} i ${c.name}`); return decide(W, p.id, c, a.type, x);
};
// Publikt bolag kräver 500 000 kr i aktiekapital. Det som saknas flyttas från fritt eget kapital (fondemission).
major.publ = (W, c) => { need(c.form === 'AB' && !c.publ, 'Bolaget är redan publikt eller inte ett aktiebolag.'); K.flush(W, c); const miss = Math.max(0, 500000 + K.acc(c, 2081)), free = K.equity(c) + K.acc(c, 2081); need(free >= miss, `Aktiekapitalet måste vara minst 500 000 kr. ${kr(miss)} saknas och fritt eget kapital är ${kr(Math.max(0, free))}. Tjäna ihop det, sätt in tillskott eller ta in en investerare.`); K.pay(W, c, 1400, 6990, 'Ändrad bolagsordning och registrering', { vat: false }); if (miss) post(W, c, 'Fondemission: ökat aktiekapital', [[2091, miss], [2081, -miss]], 'protokoll'); c.publ = 1; K.letter(W, c, 'bv', 'Bolaget är publikt', `${c.name} är registrerat som publikt aktiebolag (publ) med ${kr(-K.acc(c, 2081))} i aktiekapital.`); };
act.board = (W, p, a) => { const c = co(W, p, a, 'vd'); K.hasBank(c); c.board ||= []; if (a.what === 'auditor') { if (c.auditor) { need(!c.sym && !c.ipo, 'Ett bolag på väg till eller på börsen måste ha revisor.'); c.auditor = 0; return; } K.pay(W, c, 4000, 6530, 'Uppdragsavtal med auktoriserad revisor', { by: p.nick }); c.auditor = 1; return; } if (a.what === 'remove') { need(!c.sym && !c.ipo, 'Styrelsen kan inte minskas under noteringen.'); c.board = c.board.filter(b => b.id !== a.id); return; } need(c.board.length < 7, 'Högst sju externa ledamöter.'); need(c.form === 'AB', 'Kräver aktiebolag.'); K.pay(W, c, 12000, 6530, 'Rekrytering av styrelseledamot', { by: p.nick }); const b = { id: nid(W, 'y'), n: `${K.pick(W, FIRST)} ${K.pick(W, LAST)}`, since: W.day, x: K.pick(W, ['tidigare vd i ett börsbolag', 'revisor med trettio års erfarenhet', 'jurist inom börsrätt', 'entreprenör som byggt två bolag', 'finanschef i ett industriföretag']) }; c.board.push(b); noteCo(W, c, `${b.n}, ${b.x}, har valts in i styrelsen som oberoende ledamot.`, 'good'); };
major.consent = (W, c, a) => { c.agreement = { consent: a.on, text: a.text }; };
major.role = (W, c, a) => {
  const m = c.members[a.pid]; need(m, 'Personen är inte kvar.'); need(a.role === 'vd' || Object.entries(c.members).some(([id, x]) => id !== a.pid && x.role === 'vd'), 'Företaget måste ha en VD.');
  need(!a.salary || c.tax.emp === 2, 'Arbetsgivarregistrering krävs för att betala lön.'); Object.assign(m, { role: a.role, board: a.board, sign: a.role === 'vd', salary: a.salary }); note(W, a.pid, `Din roll i ${c.name} är nu ${K.MEMBER_ROLES[a.role]}${a.salary ? ` med lön ${kr(a.salary)}/mån` : ''}.`);
};
major.dividend = (W, c, a) => {
  K.flush(W, c); const restricted = c.form === 'AB' ? -K.acc(c, 2081) : 0, free = K.equity(c) - restricted;
  need(free >= a.amount, c.form === 'AB' ? `Det fria egna kapitalet är bara ${kr(Math.max(0, free))}.` : `Det egna kapitalet räcker inte (${kr(Math.max(0, free))}).`); need(K.cash(c) >= a.amount, 'Det finns inte så mycket på företagskontot.');
  post(W, c, c.form === 'AB' ? 'Utdelning till ägare' : 'Egna uttag', [[c.form === 'AB' ? 2091 : 2013, a.amount], [1930, -a.amount]], 'protokoll'); payHolders(W, c, a.amount, c.form === 'AB' ? .2 : 0);
};
export function payHolders(W, c, amount, tax) {
  const T = K.totalShares(c);
  for (const [h, n] of Object.entries(c.owners)) { const x = Math.floor(amount * n / T); if (!x) continue;
    if (h === 'public') W.fund += x; else if (h[0] === 'p') { const p = W.players[h.slice(2)]; if (p) { const net = x - R(x * tax); p.cash += net; p.realized += net; note(W, p.id, `${c.name} betalade ut ${kr(net)} till dig${tax ? ' efter skatt' : ''}.`, 'good'); } }
    else { const o = W.companies[h.slice(2)]; if (o?.status === 'active') post(W, o, `Utdelning från ${c.name}`, [[1930, x], [8210, -x]], 'avtal'); } }
}
major.invest = (W, c, a) => {
  const T = K.totalShares(c), n = R(T * a.pct / (100 - a.pct)); K.hasBank(c);
  if (a.inv) { const p = P(W, a.inv); need(p.cash >= a.price, 'Investeraren har inte pengarna.'); p.cash -= a.price; p.basis[c.id] = (p.basis[c.id] || 0) + a.price; c.owners['p:' + a.inv] = (c.owners['p:' + a.inv] || 0) + n; setMember(W, c, 'p:' + a.inv); c.members[a.inv].board = true; }
  else c.owners.public = (c.owners.public || 0) + n;
  const q = Math.min(a.price, n * 25); post(W, c, 'Nyemission', [[1930, a.price], [2081, -q], [2097, -(a.price - q)]], 'protokoll'); news(W, `${c.name} tar in ${kr(a.price)} i nytt kapital.`, 'Företag'); noteCo(W, c, `${c.name} fick in ${kr(a.price)} i nyemissionen.`, 'good');
};
act.leave = (W, p, a) => { const c = C(W, a.cid); need(c.members[p.id] && !(c.owners['p:' + p.id] > 0), 'Sälj dina andelar först. Då lämnar du företaget automatiskt.'); need(c.members[p.id].role !== 'vd', 'Utse en ny VD först.'); delete c.members[p.id]; };
act.inject = (W, p, a) => {
  const c = co(W, p, a, 'bank'); K.hasBank(c); const n = int(a.amount, 100, 1e12);
  if (a.from) { const f = C(W, a.from); need(K.can(W, p.id, f, 'bank') && f.status === 'active' && f.id !== c.id, 'Välj ett annat eget företag.'); need(K.avail(f) >= n, 'Det företaget har inte pengarna.'); need((c.owners['c:' + f.id] || 0) / K.totalShares(c) > .5, 'Överföringar går bara från moderbolag till dotterbolag. Använd utdelning åt andra hållet.'); post(W, f, `Tillskott till ${c.name}`, [[1350, n], [1930, -n]], 'avtal', p.nick); c.parentCost = (c.parentCost || 0) + n; }
  else { need(p.cash >= n, 'Du har inte så mycket privat.'); p.cash -= n; p.basis[c.id] = (p.basis[c.id] || 0) + n; }
  post(W, c, 'Ägartillskott', [[1930, n], [2093, -n]], 'avtal', p.nick);
};

// ---------- värdering ----------
export function valuation(W, c) {
  if (c.status !== 'active') return c.status === 'forming' ? c.escrow : 0;
  const e = K.equity(c) + Object.values(c.props).reduce((s, id) => s + (W.props.find(x => x.id === id)?.val || 0), 0) - (K.acc(c, 1110)) + hold(W, c);
  const h = c.hist.slice(-6); if (!h.length || c.industry === 'holding') return Math.max(0, R(e));
  const ann = h.reduce((a, x) => a + x.core, 0) / h.length * 12 * (1 - CORP_TAX), conf = Math.min(1, c.hist.length / 9) * (.6 + c.rep / 160);
  const good = ann > 0 ? ann * INDUSTRIES[c.industry].m * .7 * conf * (.75 + W.macro.demand * .25) : Math.max(ann * .7, -.3 * Math.max(0, e));
  return Math.max(0, R(e + good));
}
const hold = (W, c) => { let s = 0; for (const o of Object.values(W.companies)) { const n = o.owners['c:' + c.id]; if (n && o !== c && o.status === 'active') s += o.sym ? n * (W.stocks[o.sym]?.px || 0) : valuation(W, o) * n / K.totalShares(o); } for (const [sym, h] of Object.entries(c.holdings)) s += h.q * pxOf(W, sym); return s - K.acc(c, 1350); };

// ---------- avslut ----------
function clear(W, c, st) {
  c.status = st; c.ended = R(W.day); c.offers = {}; c.staff = []; c.ev = []; c.leads = []; c.orders = []; c.po = []; c.camps = []; c.votes = []; c.auto = {}; W.procs = W.procs.filter(q => q.cid !== c.id); W.offers = W.offers.filter(o => o.cid !== c.id); W.ads = W.ads.filter(x => x.cid !== c.id);
  dropFor(W, 'c:' + c.id); c.board = []; c.auditor = 0; c.ipo = null;
  for (const id of c.props) { const x = W.props.find(x => x.id === id); if (x) { x.owner = null; x.sale = true; } } c.props = [];
  if (c.sym) { delete W.stocks[c.sym]; for (const o of [...Object.values(W.players), ...Object.values(W.companies)]) delete o.holdings[c.sym]; }
}
function realise(W, c) { // säljer allt och betalar skulder, returnerar överskott (kan vara negativt)
  K.flush(W, c); let got = K.cash(c) + R(K.stockValue(c) * .45) + R((K.acc(c, 1220) + K.acc(c, 1229)) * .4) + R(K.acc(c, 1510) * .7) + R(K.acc(c, 1480) * .2) + K.acc(c, 1630);
  for (const id of c.props) got += R((W.props.find(x => x.id === id)?.val || 0) * .88);
  for (const [s, h] of Object.entries(c.holdings)) got += R(h.q * pxOf(W, s) * .97);
  for (const o of Object.values(W.companies)) { const n = o.owners['c:' + c.id]; if (n) { got += R(valuation(W, o) * n / K.totalShares(o) * .6); delete o.owners['c:' + c.id]; o.owners.public = (o.owners.public || 0) + n; } }
  return got - Math.max(0, K.debts(c) + 0);
}
export function bankrupt(W, c, why) {
  const rest = realise(W, c), T = K.totalShares(c);
  for (const pid of Object.keys(c.members)) { const p = W.players[pid], share = (c.owners['p:' + pid] || 0) / T; if (!p) continue; p.history.unshift({ n: c.name, t: 'Konkurs', day: R(W.day) }); p.score = Math.max(0, p.score - (c.members[pid].role === 'vd' ? 25 : 12));
    if (c.form !== 'AB' && rest < 0) { const d = R(-rest * share); p.debt += d; note(W, pid, `Som ägare i ${K.own(FORMS, c.form) ? FORMS[c.form].toLowerCase() : ''} ansvarar du personligen för ${kr(d)} av skulderna.`, 'bad'); }
    else if (rest > 0) p.cash += R(rest * share); note(W, pid, `${c.name} har gått i konkurs. ${why}`, 'bad', c.id); }
  for (const h of Object.keys(c.owners)) if (h[0] === 'c') { const o = W.companies[h.slice(2)], b = K.acc(o || { acc: {} }, 1350); if (o?.status === 'active' && b > 0) { const x = Math.min(b, c.parentCost || b); post(W, o, `Nedskrivning ${c.name}`, [[7970, x], [1350, -x]], 'bokslut-not'); } }
  clear(W, c, 'konkurs'); news(W, `${c.name} har gått i konkurs.`, 'Företag'); audit(W, 'System', `Konkurs ${c.name}`);
}
major.konkurs = (W, c) => bankrupt(W, c, 'Ägarna ansökte själva.');
major.liquidate = (W, c) => {
  need(!c.sym, 'Ett noterat bolag kan inte avvecklas så här.'); K.flush(W, c); const open = K.debts(c); need(K.avail(c) >= 0 && realise(structuredClone({ ...W, _vouchers: [], _audit: [] }), structuredClone(c)) >= 0, `Skulderna (${kr(open)}) är större än tillgångarna. Då är konkurs enda vägen.`);
  const rest = realise(W, c), T = K.totalShares(c); for (const [h, n] of Object.entries(c.owners)) { const x = R(rest * n / T); if (h[0] === 'p' && W.players[h.slice(2)]) { W.players[h.slice(2)].cash += x; note(W, h.slice(2), `${c.name} är avvecklat. Du fick ${kr(x)}.`, 'info'); W.players[h.slice(2)].history.unshift({ n: c.name, t: 'Avvecklat', day: R(W.day) }); } else if (h[0] === 'c') { const o = W.companies[h.slice(2)]; if (o?.status === 'active') post(W, o, `Skifte från ${c.name}`, [[1930, x], [3970, -x]], 'avtal'); } }
  clear(W, c, 'avslutat');
};
major.merge = (W, c, a, pid) => {
  const t = C(W, a.target); need(t.status === 'active' && !t.sym && !c.sym, 'Båda bolagen måste vara aktiva och onoterade.'); need(t.owners['c:' + c.id] === K.totalShares(t), 'Dotterbolaget måste ägas till 100 procent.'); need(!t.props.length, 'Sälj dotterbolagets fastigheter först.'); need(!Object.values(W.companies).some(o => o.owners['c:' + t.id]) && !Object.keys(t.holdings).length, 'Dotterbolaget äger andra bolag eller aktier. Sälj dem först.');
  K.flush(W, t); K.flush(W, c); const L = [], eq = K.equity(t), own = Math.min(K.acc(c, 1350), eq > 0 ? eq : 0);
  for (const k in t.acc) { const n = +k; if (n < 2000 || (n >= 2300 && n < 3000)) if (t.acc[k]) L.push([n, t.acc[k]]); }
  L.push([1350, -own], [2091, own - eq]); post(W, c, `Fusion med ${t.name}`, L, 'avtal');
  for (const [k, i] of Object.entries(t.inv)) stock(c, k, i.q, i.v, i.ql); for (const k of ['staff', 'bills', 'recv', 'loans', 'leases', 'decls', 'kvitton', 'po', 'orders']) c[k].push(...t[k]); for (const q of W.procs) if (q.cid === t.id && q.kind === 'deliver') q.cid = c.id; c.brand = Math.min(100, c.brand + t.brand * .5); for (const k in t.offers) c.offers[k] ||= t.offers[k];
  t.acc = {}; t.inv = {}; t.holdings = {}; clear(W, t, 'avslutat'); news(W, `${t.name} har gått upp i ${c.name}.`, 'Företag');
};
act.reconstruct = (W, p, a) => { // skuldförhandling
  const c = co(W, p, a, 'bank'); need(c.bills.length, 'Det finns inga obetalda räkningar.'); need(!K.procOf(W, 'recon', c.id), 'En förhandling pågår redan.'); need(W.day - (c.reconAt ?? -999) > 60, 'Borgenärerna vill inte förhandla igen så snart.'); c.reconAt = W.day; K.addProc(W, 'recon', 'nego', { cid: c.id, label: 'Skuldförhandling' });
};
on.recon = (W, q) => { const c = W.companies[q.cid]; if (c?.status !== 'active' || !c.bills.length) return; const tot = c.bills.reduce((s, b) => s + b.amt, 0), pr = .35 + c.rep / 200 + (c.staff.some(s => s.role === 'jurist') ? .15 : 0);
  if (K.chance(W, pr)) { const cut = K.between(W, .1, .35); let s = 0; for (const b of c.bills) { const x = R(b.amt * cut); b.amt -= x; b.due = W.day + 30; b.late = 0; s += x; } post(W, c, 'Ackord: nedskrivna skulder', [[2440, s], [3990, -s]], 'avtal'); c.bad = 0; c.rep -= 4; noteCo(W, c, `Borgenärerna gick med på att skriva ned ${kr(s)} och ge 30 dagar till.`, 'good'); }
  else { for (const b of c.bills) b.due = Math.max(b.due, W.day + 8); noteCo(W, c, `Borgenärerna sa nej till nedskrivning av ${kr(tot)} men väntar några dagar till.`, 'warn'); } };
act.sellAssets = (W, p, a) => { const c = co(W, p, a, 'trade'); K.flush(W, c); const pid = a.pid; need(own(c.inv, pid) && c.inv[pid].q > 0, 'Inget att sälja.'); const i = c.inv[pid], got = R(i.v * .6), v = R(got * .25); post(W, c, `Utförsäljning ${PRODUCTS[pid].n}`, [[1930, got + v], [3001, -got], [2611, -v]], 'kvitto', p.nick); post(W, c, 'Kostnad sålda varor', [[4010, i.v], [1460, -i.v]], 'lager'); i.q = 0; i.v = 0; };
