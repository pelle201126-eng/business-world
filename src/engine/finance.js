// Bank, lån, skatt, löner, månads- och årsbokslut.
import { AG, CORP_TAX, EF_TAX, VAT } from './config.js';
import { BANKS, LEASES, KVITTON, INDUSTRIES, ACCOUNTS, ROLES, CHANNELS } from './data.js';
import * as K from './core.js';
import { valuation, bankrupt } from './company.js';
import { VENUES } from './venues.js';
const { act, on, need, co, post, pay, charge, note, noteCo, kr, R, nid, int, own, clamp } = K;

// ---------- konto och myndighetsregistreringar ----------
act.openBank = (W, p, a) => { const c = co(W, p, a, 'bank'); need(!c.bank, 'Ni har redan en bank eller en pågående ansökan.'); need(own(BANKS, a.bank), 'Välj bank.'); c.bank = { id: a.bank, ok: false }; K.addProc(W, 'bank', 'bank', { cid: c.id, label: `Öppna konto i ${BANKS[a.bank].n}` }); };
on.bank = (W, q) => {
  const c = W.companies[q.cid]; if (!c || c.status !== 'active') return;
  if (!q.late && K.chance(W, .12)) { K.addProc(W, 'bank', 'kompl', { cid: c.id, late: 1, label: 'Banken kontrollerar ägarna' }); return noteCo(W, c, 'Banken vill göra en extra kundkontroll. Det tar lite längre tid.', 'warn'); }
  c.bank.ok = true; if (c.escrow) post(W, c, 'Insatt startkapital', [[1930, c.escrow], [c.form === 'AB' ? 2081 : 2093, -c.escrow]], 'bankintyg');
  for (const [pid, n] of Object.entries(c.founders)) if (W.players[pid]) W.players[pid].basis[c.id] = n; c.escrow = 0;
  noteCo(W, c, `Företagskontot hos ${BANKS[c.bank.id].n} är öppet med ${kr(K.cash(c))}.`, 'good');
};
const TAXN = { f: 'F-skatt', vat: 'Momsregistrering', emp: 'Arbetsgivarregistrering' };
act.applyTax = (W, p, a) => { const c = co(W, p, a, 'bank'); need(own(TAXN, a.kind), 'Okänd ansökan.'); need(!c.tax[a.kind], 'Redan ansökt.'); c.tax[a.kind] = 1; K.addProc(W, 'tax', a.kind === 'f' ? 'ftax' : a.kind, { cid: c.id, k: a.kind, label: TAXN[a.kind] }); };
on.tax = (W, q) => { const c = W.companies[q.cid]; if (!c) return; if (!q.late && K.chance(W, .1)) { K.addProc(W, 'tax', 'kompl', { cid: c.id, k: q.k, late: 1, label: TAXN[q.k] + ' (granskas)' }); return noteCo(W, c, `Skatteverket granskar ansökan om ${TAXN[q.k].toLowerCase()} lite extra.`, 'warn'); } c.tax[q.k] = 2; noteCo(W, c, `${TAXN[q.k]} är godkänd.`, 'good'); };

// Samlad företagsregistrering: F-skatt, moms och arbetsgivare i samma ansökan
act.taxReg = (W, p, a) => {
  const c = co(W, p, a, 'bank'), ks = ['f', 'vat', 'emp'].filter(k => a[k] && !c.tax[k]); need(ks.length, 'Välj minst en registrering som inte redan är gjord.'); need(a.signed === true, 'Ansökan måste skrivas under.'); need(!c.taxq, 'Besvara Skatteverkets fråga först.');
  const rev = int(a.rev, 0, 1e9, 'Beräknad omsättning'), profit = int(a.profit, 0, 1e9, 'Beräknat överskott'); need(profit <= rev, 'Överskottet kan inte vara större än omsättningen.'); if (ks.includes('f')) c.pre = { rev, profit, mon: R(profit * (c.form === 'AB' ? CORP_TAX : EF_TAX) / 12) };
  for (const k of ks) c.tax[k] = 1; K.addProc(W, 'taxreg', 'ftax', { cid: c.id, k: 'reg', ks, label: 'Företagsregistrering hos Skatteverket' }); K.letter(W, c, 'sv', 'Vi har tagit emot din anmälan', `Ansökan gäller ${ks.map(k => TAXN[k].toLowerCase()).join(', ')}. Registreringen är kostnadsfri.`);
};
on.taxreg = (W, q) => {
  const c = W.companies[q.cid]; if (!c || c.status !== 'active') return;
  if (!q.late && (c.pre?.rev === 0 || K.chance(W, .2))) { c.taxq = { ks: q.ks, t: 'Visa att du bedriver näringsverksamhet. Beskriv hur du ska få kunder och vad du har köpt in eller planerar att köpa in.' }; K.letter(W, c, 'sv', 'Vi behöver fler uppgifter', c.taxq.t); return noteCo(W, c, 'Skatteverket har en fråga om er registrering.', 'warn'); }
  for (const k of q.ks) c.tax[k] = 2; K.letter(W, c, 'sv', 'Beslut om registrering', `${c.name} är ${[q.ks.includes('f') && 'godkänt för F-skatt', q.ks.includes('vat') && 'registrerat för moms', q.ks.includes('emp') && 'registrerat som arbetsgivare'].filter(Boolean).join(', ')}.${q.ks.includes('vat') ? ' Moms redovisas varje månad.' : ''}${q.ks.includes('f') && c.pre?.mon ? ` Den preliminära skatten är ${kr(c.pre.mon)} i månaden.` : ''}`); noteCo(W, c, 'Skatteverket har godkänt registreringen.', 'good');
};
act.taxAnswer = (W, p, a) => { const c = co(W, p, a, 'bank'); need(c.taxq, 'Det finns ingen fråga att svara på.'); K.text(a.text, 20, 400, 'Svaret'); const ks = c.taxq.ks; c.taxq = null; K.addProc(W, 'taxreg', 'kompl', { cid: c.id, k: 'reg', ks, late: 1, label: 'Skatteverket läser ditt svar' }); };
act.changePre = (W, p, a) => { const c = co(W, p, a, 'book'), n = int(a.profit, 0, 1e9, 'Beräknat överskott'); need(c.tax.f === 2, 'Kräver F-skatt.'); c.pre = { ...(c.pre || {}), profit: n, mon: R(n * (c.form === 'AB' ? CORP_TAX : EF_TAX) / 12) }; K.letter(W, c, 'sv', 'Beslut om preliminär skatt', `Den preliminära skatten är från och med nu ${kr(c.pre.mon)} i månaden.`); };
// Skattekonto
act.taxDeposit = (W, p, a) => { const c = co(W, p, a, 'bank'); K.hasBank(c); const n = int(a.amount, 1, 1e12); need(K.cash(c) >= n, 'Pengarna räcker inte.'); post(W, c, 'Inbetalning till skattekontot', [[1630, n], [1930, -n]], 'bank', p.nick); tlog(W, c, 'Inbetalning', n); };
act.taxWithdraw = (W, p, a) => { const c = co(W, p, a, 'bank'); K.hasBank(c); const n = int(a.amount, 1, 1e12); need(K.acc(c, 1630) >= n, 'Så mycket finns inte på skattekontot.'); need(!c.decls.some(d => d.due < W.day), 'Det finns förfallna deklarationer. Lämna dem först.'); post(W, c, 'Utbetalning från skattekontot', [[1930, n], [1630, -n]], 'bank', p.nick); tlog(W, c, 'Utbetalning', -n); };
const tlog = (W, c, t, n) => { (c.taxlog ||= []).unshift({ day: R(W.day), t, n, bal: K.acc(c, 1630) }); if (c.taxlog.length > 40) c.taxlog.length = 40; };

// ---------- kredit ----------
export function score(W, c) {
  const eq = K.equity(c), assets = Math.max(1, K.sumAcc(c, 1000, 1999)), L = K.ltm(c), own = Object.keys(c.members).map(id => W.players[id]).filter(Boolean);
  let s = 34 + clamp(eq / assets, -1, 1) * 22 + Math.min(14, c.hist.length * 1.8) + (L.rev > 0 ? clamp(L.res / L.rev, -.4, .3) * 45 : -4) + Math.min(10, L.rev / 120000) + (c.rep - 50) / 6;
  s -= Math.min(22, K.debts(c) / Math.max(20000, eq + 1) * 7); s -= c.bills.filter(b => b.due < W.day).length * 6 + c.decls.filter(d => d.due < W.day).length * 6 + (c.missed || 0) * 8;
  s += own.length ? (own.reduce((a, p) => a + p.score, 0) / own.length - 60) / 3 : 0; if (c.staff.some(x => x.role === 'ekonom')) s += 4;
  return clamp(R(s - (1 - W.macro.demand) * 12), 1, 99);
}
export const maxLoan = (W, c, b) => { const s = score(W, c), L = K.ltm(c), ann = L.n ? L.rev / (L.n + .5) * 12 : 0, prop = c.props.length * 0; return Math.max(0, R((Math.max(0, K.equity(c)) * 1.3 + ann * .22 + 12000) * BANKS[b].maxMul * clamp((s - 20) / 45, 0, 1.4) + prop - c.loans.filter(l => !l.prop).reduce((a, l) => a + l.left, 0) * .9)); };
act.applyLoan = (W, p, a) => {
  const c = co(W, p, a, 'bank'); K.hasBank(c); need(own(BANKS, a.bank), 'Välj bank.'); const amount = int(a.amount, 5000, 1e10, 'Lånet'), months = int(a.months, 3, 60, 'Löptiden'); need(!K.procOf(W, 'loan', c.id, a.bank), 'Banken behandlar redan en ansökan.');
  K.addProc(W, 'loan', 'loan', { cid: c.id, k: a.bank, amount, months, credit: !!a.credit, label: `${a.credit ? 'Checkkredit' : 'Låneansökan'} hos ${BANKS[a.bank].n}` });
};
on.loan = (W, q) => {
  const c = W.companies[q.cid]; if (c?.status !== 'active') return; const B = BANKS[q.k], s = score(W, c), mx = maxLoan(W, c, q.k) * (q.credit ? .35 : 1);
  if (s < B.strict - 12 || mx < 5000) return noteCo(W, c, `${B.n} avslår ansökan. Kreditbetyg ${s} av 100. ${s < B.strict - 12 ? 'Banken vill se bättre historik och resultat.' : 'Företaget har för låga intäkter eller för mycket skulder.'}`, 'bad');
  const amount = R(Math.min(q.amount, mx) / 500) * 500, rate = +(W.macro.rate + B.margin + clamp((70 - s) / 12, -1, 5) + (q.credit ? 1.5 : 0)).toFixed(2);
  c.loanOffers.push({ id: nid(W, 'l'), bank: q.k, amount, months: q.months, rate, credit: q.credit, exp: W.day + (W.mode === 'DEMO' ? 60 : 20), tried: 0 }); noteCo(W, c, `${B.n} erbjuder ${q.credit ? 'checkkredit' : 'lån'} på ${kr(amount)} till ${rate} %.${amount < q.amount ? ' Det är mindre än ni sökte.' : ''}`, 'good');
};
act.loanOffer = (W, p, a) => {
  const c = co(W, p, a, 'bank'), o = c.loanOffers.find(o => o.id === a.id); need(o, 'Erbjudandet har gått ut.'); const drop = () => { c.loanOffers = c.loanOffers.filter(x => x !== o); };
  if (a.what === 'no') return drop();
  if (a.what === 'nego') { need(!o.tried, 'Banken har redan gett sitt slutbud.'); o.tried = 1; K.addProc(W, 'rate', 'nego', { cid: c.id, k: o.id, label: 'Ränteförhandling' }); return; }
  need(o.credit || o.amount <= maxLoan(W, c, o.bank) * 1.15 + 1000, 'Företagets ekonomi har försämrats och banken drar tillbaka erbjudandet.'); drop();
  if (o.credit) { c.credit = { bank: o.bank, limit: Math.max(o.amount, c.credit?.limit || 0), rate: o.rate }; return noteCo(W, c, `Checkkredit på ${kr(o.amount)} är aktiv.`, 'good'); }
  c.loans.push({ id: o.id, bank: o.bank, left: o.amount, orig: o.amount, rate: o.rate, mon: R(o.amount / o.months) }); post(W, c, `Lån från ${BANKS[o.bank].n}`, [[1930, o.amount], [2350, -o.amount]], 'låneavtal', p.nick); noteCo(W, c, `Lånet på ${kr(o.amount)} är utbetalt.`, 'good');
};
on.rate = (W, q) => { const c = W.companies[q.cid], o = c?.loanOffers.find(o => o.id === q.k); if (!o) return; const s = score(W, c); if (K.chance(W, clamp(.2 + s / 160, .1, .75))) { const d = +K.between(W, .3, 1.3).toFixed(2); o.rate = +(o.rate - d).toFixed(2); noteCo(W, c, `Banken sänkte räntan med ${d} procentenheter till ${o.rate} %.`, 'good'); } else noteCo(W, c, 'Banken höll fast vid sin ränta.', 'warn'); };
act.repay = (W, p, a) => { const c = co(W, p, a, 'bank'), l = c.loans.find(l => l.id === a.id); need(l, 'Lånet finns inte.'); const n = Math.min(l.left, int(a.amount, 1, 1e12)); need(K.avail(c) >= n, 'Pengarna räcker inte.'); post(W, c, 'Extra amortering', [[2350, n], [1930, -n]], 'bank', p.nick); l.left -= n; if (!l.left) c.loans = c.loans.filter(x => x !== l); };
act.payBill = (W, p, a) => { const c = co(W, p, a, 'bank'), b = c.bills.find(b => b.id === a.id); need(b, 'Fakturan är redan betald.'); need(K.avail(c) >= b.amt, `Pengarna räcker inte. Fakturan är på ${kr(b.amt)}.`); payBill(W, c, b, p.nick); };
const payBill = (W, c, b, by) => { post(W, c, `Betald faktura: ${b.to}`, [[2440, b.amt], [1930, -b.amt]], 'bank', by); c.bills = c.bills.filter(x => x !== b); };
act.transfer = (W, p, a) => { // betala ett annat spelarföretag (tjänst/avtal) – bokförs hos båda
  const c = co(W, p, a, 'bank'), t = Object.values(W.companies).find(x => x.name.toLowerCase() === String(a.to).trim().toLowerCase() && x.status === 'active'); need(t && t !== c, 'Hittar inget aktivt företag med det namnet.'); K.hasBank(t); const n = int(a.amount, 1, 1e12), txt = K.text(a.text, 2, 80, 'Meddelandet'); need(n <= 5e6, 'Högst 5 miljoner per överföring.'); need(K.cash(c) >= n, 'Pengarna räcker inte.');
  post(W, c, `Överföring till ${t.name}: ${txt}`, [[6990, n], [1930, -n]], 'bank', p.nick); post(W, t, `Överföring från ${c.name}: ${txt}`, [[1930, n], [3990, -n]], 'bank'); t.mon.xfer = (t.mon.xfer || 0) + n; t.mon.xrev = (t.mon.xrev || 0) + n; noteCo(W, t, `${c.name} skickade ${kr(n)}: ${txt}`, 'good');
};
act.lease = (W, p, a) => { const c = co(W, p, a, 'bank'); K.hasBank(c); need(own(LEASES, a.item), 'Välj utrustning.'); need(score(W, c) >= 30, `Leasingbolaget säger nej. Kreditbetyg ${score(W, c)} av 100, minst 30 krävs.`); need(c.leases.length < 12, 'Max 12 avtal.'); pay(W, c, LEASES[a.item].month, 5615, `Första hyran: ${LEASES[a.item].n}`, { ref: 'leasingavtal', by: p.nick }); c.leases.push({ id: nid(W, 'e'), item: a.item, until: W.day + 180 }); };
act.endLease = (W, p, a) => { const c = co(W, p, a, 'bank'), l = c.leases.find(l => l.id === a.id); need(l, 'Avtalet finns inte.'); if (W.day < l.until) pay(W, c, LEASES[l.item].month * 2, 5615, 'Lösen av leasingavtal i förtid', { by: p.nick }); c.leases = c.leases.filter(x => x !== l); };
// privat ekonomi
act.privLoan = (W, p, a) => { const n = int(a.amount, 1000, 60000), cap = R(60000 * clamp(p.score / 60, 0, 1)) - p.debt; need(n <= cap, `Banken lånar ut högst ${kr(Math.max(0, cap))} till dig privat just nu.`); p.cash += n; p.debt += n; note(W, p.id, `Privatlån på ${kr(n)} utbetalt. Ränta ${(W.macro.rate + 6).toFixed(1)} %.`); };
act.privRepay = (W, p, a) => { const n = Math.min(p.debt, int(a.amount, 1, 1e9)); need(n > 0 && p.cash >= n, 'Det går inte att betala så mycket.'); p.cash -= n; p.debt -= n; };
act.gig = (W, p) => { need(!W.procs.some(q => q.kind === 'gig' && q.pid === p.id), 'Du jobbar redan ett pass.'); K.addProc(W, 'gig', 'gig', { pid: p.id, label: 'Extrajobb' }); };
on.gig = (W, q) => { const p = W.players[q.pid]; if (p) { const n = R(K.between(W, 1400, 2200)); p.cash += n; note(W, p.id, `Passet är klart. Du fick ${kr(n)} efter skatt.`, 'good'); } };

// ---------- bokföring ----------
const MAN = a => (a >= 5000 && a <= 6999) || a === 2999 || a === 1790;
act.manual = (W, p, a) => { const c = co(W, p, a, 'book'), d = +a.debit, k = +a.credit, n = int(a.amount, 1, 1e9); need(own(ACCOUNTS, String(d)) && own(ACCOUNTS, String(k)) && MAN(d) && MAN(k) && d !== k, 'Manuella verifikationer går mellan kostnadskonton (5000–6999), 1790 och 2999. Bank, kunder och intäkter bokförs bara av riktiga händelser.'); need((c.acc[k] || 0) >= n || k === 1790 || k === 2999 ? (c.acc[k] || 0) >= n : false, `Det finns inte ${kr(n)} på konto ${k} att flytta.`); post(W, c, K.text(a.text, 3, 100, 'Beskrivningen'), [[d, n], [k, -n]], 'rättelse', p.nick); };
act.bookReceipt = (W, p, a) => { const c = co(W, p, a, 'book'), q = c.kvitton.find(x => x.id === a.id); need(q, 'Kvittot är redan bokfört.'); const k = +a.acct; need(own(ACCOUNTS, String(k)) && k >= 5000 && k < 7000, 'Välj ett kostnadskonto.'); post(W, c, q.t, [[k, q.amt], [2999, -q.amt]], 'kvitto', p.nick); c.kvitton = c.kvitton.filter(x => x !== q); const ok = k === q.right; c.errs = (c.errs || 0) + (ok ? 0 : 1); c.rights = (c.rights || 0) + (ok ? 1 : 0); return { ok, right: `${q.right} ${ACCOUNTS[q.right]}` }; };

// ---------- skattedeklarationer ----------
act.fileTax = (W, p, a) => { const c = co(W, p, a, 'book'), d = c.decls.find(d => d.id === a.id); need(d, 'Deklarationen är redan klar.'); fileDecl(W, c, d, p.nick); };
// Den ifyllda blanketten jämförs med bokföringen. Första felet ger en fråga, andra ger skattetillägg.
act.fileForm = (W, p, a) => {
  const c = co(W, p, a, 'book'), d = c.decls.find(d => d.id === a.id); need(d?.tr, 'Deklarationen är redan inlämnad.'); need(a.signed === true, 'Deklarationen måste skrivas under.'); const b = a.boxes || {}, wrong = Object.keys(d.tr).filter(k => { const v = Number(b[k]); need(Number.isInteger(v), `Fält ${k} måste vara ett heltal.`); return Math.abs(v - d.tr[k]) > 1; });
  if (wrong.length && !d.q) { d.q = 1; K.letter(W, c, 'sv', 'Fråga om din deklaration', `Uppgifterna i fält ${wrong.join(', ')} för ${d.per} stämmer inte med våra kontrolluppgifter. Rätta och lämna in igen. Blir det fel igen kan du få skattetillägg.`); return { q: 1, wrong }; }
  if (wrong.length) { const miss = wrong.reduce((s, k) => s + Math.abs(Number(b[k]) - d.tr[k]) * (k === '10' || k === '48' || k === '487' || k === '497' ? 1 : 0), 0), x = R(Math.min(miss, Math.abs(dnet(d)) + 5000) * .2); d.late += x; K.letter(W, c, 'sv', 'Beslut om skattetillägg', `Deklarationen för ${d.per} var fortfarande fel. Vi har rättat den${x ? ` och beslutat om skattetillägg på ${kr(x)}` : ''}.`); fileDecl(W, c, d, p.nick); return { fixed: 1, x }; }
  fileDecl(W, c, d, p.nick); return { done: 1 };
};
export const dnet = d => (d.vat || 0) + (d.ag || 0) + (d.tax || 0) + (d.pre || 0) + (d.late || 0);
function fileDecl(W, c, d, by, force) {
  const net = dnet(d), sk = net > 0 && !force ? Math.min(net, Math.max(0, K.acc(c, 1630))) : 0; need(force || net <= 0 || K.avail(c) + sk >= net, `Det saknas pengar. Att betala: ${kr(net)}. Du kan begära anstånd.`);
  const L = [[2650, d.vat], [2710, d.pt], [2731, d.ag - d.pt], [2512, d.tax], [2518, d.pre || 0], [6990, d.late]];
  if (force) { c.bills.push({ id: nid(W, 'f'), to: 'Kronofogden', amt: net, due: W.day + 6, t: 'Restförd skatt' }); L.push([2440, -net]); } else if (net < 0 && c.formal) L.push([1630, -net]); else L.push([1630, -sk], [1930, -(net - sk)]);
  post(W, c, `${KN[d.kind] || (d.tax ? 'Inkomstskatt' : 'Moms- och arbetsgivardeklaration')} ${d.per}`, L, 'deklaration', by); c.decls = c.decls.filter(x => x !== d); if (net > sk && !force) tlog(W, c, 'Inbetalning', net - sk); tlog(W, c, `${KN[d.kind] || 'Skatt'} ${d.per}${force ? ' (restförd)' : ''}`, -net); if (force) K.letter(W, c, 'sv', 'Skulden har lämnats till Kronofogden', `${kr(net)} för ${d.per} är obetalt och har lämnats för indrivning.`);
}
const KN = { moms: 'Momsdeklaration', agi: 'Arbetsgivardeklaration', ink: 'Inkomstdeklaration', fsk: 'Preliminär skatt' };
act.deferTax = (W, p, a) => { const c = co(W, p, a, 'book'), d = c.decls.find(d => d.id === a.id); need(d, 'Finns inte.'); need(!d.def, 'Ni har redan fått anstånd en gång.'); d.def = 1; d.due = Math.max(d.due, W.day) + 30; d.late += R(Math.max(0, dnet(d)) * .02); K.letter(W, c, 'sv', 'Beslut om anstånd', `Du får anstånd med ${d.per} i 30 dagar. Ränta tillkommer.`); };

// ---------- löner och månadsskifte ----------
export const wageOf = s => s.w;
export function monthEnd(W, c) {
  K.flush(W, c); const A = (n, k, t, v) => charge(W, c, n, k, t, { vat: v });
  let gross = c.staff.reduce((s, x) => s + x.w, 0), ownG = 0; for (const m of Object.values(c.members)) ownG += m.salary || 0;
  if (gross + ownG > 0) { const g = gross + ownG, pt = R(g * .3), ag = R(g * AG), net = g - pt;
    if (K.avail(c) >= net) { post(W, c, 'Löner', [[7010, g], [2710, -pt], [1930, -net]], 'lönelista'); for (const [id, m] of Object.entries(c.members)) if (m.salary && W.players[id]) { W.players[id].cash += m.salary - R(m.salary * .3); } c.unpaid = 0; }
    else { post(W, c, 'Löner (ej utbetalda)', [[7010, g], [2710, -pt], [2440, -net]], 'lönelista'); c.bills.push({ id: nid(W, 'f'), to: 'Löneskuld', amt: net, due: W.day + 4, t: 'Löner' }); c.unpaid = (c.unpaid || 0) + 1; for (const s of c.staff) s.mot -= 25; c.rep -= 5; noteCo(W, c, `${c.name} kunde inte betala lönerna.`, 'bad'); }
    post(W, c, 'Arbetsgivaravgifter', [[7510, ag], [2731, -ag]], 'lönelista'); c.pt = pt; c.ag = ag; } else { c.pt = 0; c.ag = 0; }
  if (c.bank?.ok) { A(BANKS[c.bank.id].fee, 6570, 'Bankavgift', false); for (const k in c.channels) A(CHANNELS[k].month * (1 + (W.macro.price - 1)), 5010, `${CHANNELS[k].n}, månadskostnad`, true); for (const l of c.leases) A(LEASES[l.item].month, 5615, `Leasing: ${LEASES[l.item].n}`, true); if (c.staff.length) A(R((2600 + c.staff.length * 1300) * W.macro.price), 5010, 'Lokalhyra och arbetsplatser', true); if (c.stats.sold + c.stats.b2b > 0) A(R(700 + K.monthRev(c) * .01), 6530, 'Försäkring, redovisning och administration', true); }
  if (c.auditor) A(3500, 6530, 'Revisor', true); if (c.board?.length) A(c.board.length * 5500, 6990, 'Styrelsearvoden', false); if (c.sym && c.venue) A(R(VENUES[c.venue].year / 12), 6530, `Avgifter ${VENUES[c.venue].s}`, true);
  for (const l of [...c.loans]) { const i = R(l.left * l.rate / 1200), am = Math.min(l.left, l.mon); if (K.avail(c) >= i + am) { post(W, c, `Ränta och amortering ${BANKS[l.bank].n}`, [[8410, i], [2350, am], [1930, -i - am]], 'bank'); l.left -= am; if (l.left <= 0) c.loans = c.loans.filter(x => x !== l); } else { c.missed = (c.missed || 0) + 1; A(i + 600, 8410, `Obetald ränta och avgift ${BANKS[l.bank].n}`, false); noteCo(W, c, `${c.name} missade en betalning till ${BANKS[l.bank].n}.`, 'bad'); } }
  if (c.credit && K.cash(c) < 0) { const i = R(-K.cash(c) * c.credit.rate / 1200); if (i) post(W, c, 'Ränta checkkredit', [[8410, i], [1930, -i]], 'bank'); }
  const inv = K.acc(c, 1220) + K.acc(c, 1229); if (inv > 0) { const d = Math.min(inv, Math.max(1, R(K.acc(c, 1220) / 60))); post(W, c, 'Avskrivning inventarier', [[7830, d], [1229, -d]], 'plan'); }
  if (c.props.length) { const b = K.acc(c, 1110), d = R(b * .02 / 12); if (d > 0) post(W, c, 'Avskrivning byggnader', [[7830, d], [1110, -d]], 'plan'); }
  // moms + arbetsgivare
  const u10 = -K.acc(c, 2611), u48 = K.acc(c, 2641), vat = -(K.acc(c, 2611) + K.acc(c, 2641)); if (K.acc(c, 2611) || K.acc(c, 2641)) post(W, c, 'Momsavstämning', [[2611, -K.acc(c, 2611)], [2641, -K.acc(c, 2641)], [2650, -vat]], 'moms');
  const per = `månad ${R(W.day / 30)}`, D = o => { const d = { id: nid(W, 'd'), per, vat: 0, pt: 0, ag: 0, tax: 0, late: 0, due: W.day + 20, ...o }; c.decls.push(d); if (!c.auto.tax) noteCo(W, c, `${KN[d.kind]} för ${d.per} ska lämnas inom 20 dagar: ${dnet(d) >= 0 ? 'att betala' : 'att få tillbaka'} ${kr(Math.abs(dnet(d)))}.`, 'tax'); };
  if (vat || u10 || u48) { const sal = c.mon.sal || 0, ab = c.markets.length > 1, dom = ab ? Math.min(sal, R(u10 * 4)) : sal; D({ kind: 'moms', vat, tr: { '05': dom, ...(ab ? { 36: sal - dom } : {}), 10: u10, 48: u48, 49: vat } }); }
  if (c.pt) D({ kind: 'agi', pt: c.pt, ag: c.ag + c.pt, tr: { 487: c.ag, 497: c.pt }, rows: [...c.staff.map(s => [s.name, s.w]), ...Object.entries(c.members).filter(([, m]) => m.salary).map(([id, m]) => [W.players[id]?.nick ?? 'Ägare', m.salary])].slice(0, 70) });
  if (c.formal && c.pre?.mon > 0 && c.tax.f === 2) D({ kind: 'fsk', pre: c.pre.mon });
  if (c.bank?.ok && c.stats.sold > 0 && c.kvitton.length < 4 && K.chance(W, .7)) { const [t, right, base] = K.pick(W, KVITTON), amt = R(base * K.between(W, .7, 1.6)); if (K.avail(c) > amt * 3) { post(W, c, t + ' (ej konterat)', [[2999, amt], [1930, -amt]], 'kvitto'); c.kvitton.push({ id: nid(W, 'k'), t, amt, right }); } }
  const core = c.mon.rev - c.mon.cost - (c.mon.xfer || 0) - (c.mon.once || 0);
  c.hist.push({ m: R(W.day / 30), rev: c.mon.rev, cost: c.mon.cost, res: c.mon.rev - c.mon.cost, core, xr: c.mon.xrev || 0, cash: K.cash(c), val: 0 }); if (c.hist.length > 36) c.hist.shift(); c.mon = { rev: 0, cost: 0 }; c.hist.at(-1).val = valuation(W, c);
}
export function yearEnd(W, c) {
  const res = K.result(c), t = Math.max(0, R(res * (c.form === 'AB' ? CORP_TAX : EF_TAX))), rev = -K.sumAcc(c, 3000, 3999);
  const paid = K.acc(c, 2518); if (t) post(W, c, 'Skatt på årets resultat', [[8910, t], [2512, -t]], 'bokslut'); if (paid) post(W, c, 'Avräkning preliminär skatt', [[2512, paid], [2518, -paid]], 'bokslut');
  if (t || paid) c.decls.push({ id: nid(W, 'd'), kind: 'ink', per: `år ${R(W.day / 360)}`, vat: 0, pt: 0, ag: 0, tax: t - paid, late: 0, due: W.day + 40, slut: t, paid, tr: { Överskott: Math.max(0, res) } });
  const L = []; let s = 0; for (const k in c.acc) if (k >= 3000 && c.acc[k]) { L.push([+k, -c.acc[k]]); s += c.acc[k]; } L.push([2091, s]); if (K.acc(c, 2013)) { L.push([2013, -K.acc(c, 2013)], [2091, K.acc(c, 2013)]); } post(W, c, `Bokslut år ${R(W.day / 360)}`, L, 'bokslut');
  c.reports.unshift({ y: R(W.day / 360), rev, res, tax: t, eq: K.equity(c), assets: K.sumAcc(c, 1000, 1999), staff: c.staff.length }); if (c.reports.length > 8) c.reports.pop(); noteCo(W, c, `Årsbokslutet för ${c.name} är klart. Resultat ${kr(res)}, skatt ${kr(t)}.`, res >= 0 ? 'good' : 'warn');
  if ((c.errs || 0) > 2) { charge(W, c, 2500, 6530, 'Rättning av felkonterade kvitton', {}); noteCo(W, c, 'Revisorn hittade flera felkonterade kvitton och tog betalt för att rätta dem.', 'warn'); } c.errs = 0;
}
// Betalningar, förfallna fakturor och obestånd – körs varje steg
export function dailyFinance(W, c, dt) {
  for (const b of [...c.bills]) {
    if (c.auto.bills && W.day > b.due - 2 && K.avail(c) >= b.amt) { payBill(W, c, b, 'Ekonom'); continue; }
    if (W.day > b.due && !b.late) { b.late = 1; c.rep -= 2; const f = R(60 + b.amt * .01); post(W, c, `Påminnelseavgift ${b.to}`, [[6990, f], [2440, -f]], 'faktura'); b.amt += f; noteCo(W, c, `Fakturan från ${b.to} på ${kr(b.amt)} har förfallit.`, 'bad'); }
    if (W.day > b.due + 15 && b.late === 1) { b.late = 2; c.rep -= 5; noteCo(W, c, `${b.to} har skickat skulden på ${kr(b.amt)} till inkasso.`, 'bad'); }
  }
  for (const d of [...c.decls]) {
    const net = dnet(d), can = net <= 0 || K.avail(c) + Math.max(0, K.acc(c, 1630)) >= net; if (c.auto.tax && can) { fileDecl(W, c, d, 'Ekonom'); continue; }
    if (W.day > d.due && !d.w) { d.w = 1; const fee = d.kind === 'fsk' ? R(Math.max(0, net) * .012) : 625; d.late += fee; if (c.formal) K.letter(W, c, 'sv', d.kind === 'fsk' ? 'Påminnelse om obetald skatt' : 'Beslut om förseningsavgift', d.kind === 'fsk' ? `Den preliminära skatten för ${d.per} är inte betald. Ränta tillkommer.` : `Deklarationen för ${d.per} har inte kommit in i tid. Förseningsavgiften är 625 kronor.`); noteCo(W, c, `${KN[d.kind] || 'Deklarationen'} för ${d.per} är försenad. ${kr(fee)} tillkommer.`, 'bad'); } if (W.day > d.due + 25) { if (can) fileDecl(W, c, d, 'Skatteverket'); else { fileDecl(W, c, d, 'Skatteverket', true); c.rep -= 6; noteCo(W, c, 'Obetald skatt har gått till Kronofogden.', 'bad'); } }
  }
  if (c.vh && !c.vh.done && W.day > c.vh.due) { c.vh.due = W.day + 30; c.vh.n = (c.vh.n || 0) + 1; if (c.vh.n === 1) K.letter(W, c, 'bv', 'Påminnelse: verklig huvudman', 'Anmälan har inte kommit in inom fyra veckor. Anmäl inom 30 dagar för att slippa vite.'); else { charge(W, c, 2500, 6990, 'Vite: verklig huvudman', { vat: false }); K.letter(W, c, 'bv', 'Beslut om vite', 'Anmälan saknas fortfarande. Vitet är 2 500 kronor.'); } noteCo(W, c, 'Verklig huvudman är inte anmäld.', 'warn'); }
  for (const r of [...c.recv]) if (W.day >= r.due) {
    if (r.out === 'ok' || (r.out === 'late' && W.day >= r.due + r.ld)) { post(W, c, `Inbetalning ${r.to}`, [[1930, r.amt], [1510, -r.amt]], 'bankgiro'); c.recv = c.recv.filter(x => x !== r); }
    else if (!r.w) { r.w = 1; noteCo(W, c, `${r.to} har inte betalat fakturan på ${kr(r.amt)}.`, 'warn'); } else if (r.out === 'bad' && W.day > r.due + 45) writeOff(W, c, r);
  }
  const old = c.bills.filter(b => W.day > b.due + 12).reduce((s, b) => s + b.amt, 0), dead = old > Math.max(500, K.avail(c)) || (c.bank?.ok && K.avail(c) < -500);
  if (dead) { if (!c.bad) noteCo(W, c, `${c.name} är på obestånd. Ta in pengar, sälj tillgångar eller förhandla om skulderna, annars blir det konkurs.`, 'bad'); c.bad += dt; if (c.bad > (W.mode === 'DEMO' ? 45 : 30)) bankrupt(W, c, 'Skulderna kunde inte betalas i tid.'); } else c.bad = Math.max(0, c.bad - dt * 2);
  c.boosts = c.boosts.filter(b => b.until > W.day); c.loanOffers = c.loanOffers.filter(o => o.exp > W.day); c.rep = clamp(c.rep + (52 - c.rep) * .0015 * dt, 0, 100); c.brand = clamp(c.brand * (1 - .0012 * dt), 0, 100);
}
export function writeOff(W, c, r) { const net = R(r.amt / (r.vat ? 1 + VAT : 1)); post(W, c, `Kundförlust ${r.to}`, [[6351, net], [2611, r.amt - net], [1510, -r.amt]], 'not'); c.recv = c.recv.filter(x => x !== r); noteCo(W, c, `${r.to} betalade aldrig. ${kr(net)} bokfördes som kundförlust.`, 'bad'); }
act.chase = (W, p, a) => { const c = co(W, p, a, 'bank'), r = c.recv.find(r => r.id === a.id); need(r && r.w, 'Fakturan är inte förfallen.'); need(!r.ch, 'Inkassokravet är redan skickat.'); pay(W, c, 180, 6580, 'Inkassokrav', { by: p.nick }); r.ch = 1; const ju = c.staff.some(s => s.role === 'jurist') ? .2 : 0; if (r.out === 'late') r.ld = W.day - r.due + 2; else if (K.chance(W, .35 + ju)) { r.out = 'late'; r.ld = W.day - r.due + 6; } };
act.factoring = (W, p, a) => { const c = co(W, p, a, 'bank'), r = c.recv.find(r => r.id === a.id); need(r && !r.w, 'Bara fakturor som inte förfallit kan säljas.'); const f = R(r.amt * .06); post(W, c, `Såld faktura ${r.to}`, [[1930, r.amt - f], [6570, f], [1510, -r.amt]], 'avtal', p.nick); c.recv = c.recv.filter(x => x !== r); };
