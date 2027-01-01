// Marknadsplatser med noteringskrav enligt regelverken som gällde i slutet av 2026 (förenklade för spelet).
// Huvudlistan: Nordic Main Market Rulebook, 6 juni 2026. First North: Rulebook 1 augusti 2026. Spotlight: regelverk 3 april 2026.
import * as K from './core.js';
import { valuation } from './company.js';
const { R, kr } = K;
export const EUR = W => 11 * W.macro.fx.EUR;
export const VENUES = {
  spotlight: { n: 'Spotlight Stock Market', s: 'Spotlight', float: 10, holders: 100, min: W => 2000, reports: 0, months: 0, board: 4, indep: 2, doc: 'Memorandum', adv: 'Noteringsrådgivare', fee: 250000, step: 1, year: 180000 },
  firstnorth: { n: 'Nasdaq First North Growth Market', s: 'First North', float: 10, holders: 300, min: W => 500 * EUR(W), reports: 0, one: 1, months: 12, board: 3, indep: 1, doc: 'Bolagsbeskrivning', adv: 'Certified Adviser', fee: 600000, step: 1.3, year: 420000 },
  main: { n: 'Nasdaq Stockholm, huvudlistan', s: 'Stockholmsbörsen', float: 25, holders: 500, min: W => 500 * EUR(W), reports: 2, months: 0, board: 5, indep: 2, cap: W => 1e6 * EUR(W), doc: 'Prospekt godkänt av Finansinspektionen', adv: 'Noteringsrevisor och advokat', fee: 2500000, step: 2, year: 900000 },
};
export const SIZES = [10, 15, 25, 35];
// Kan verksamheten betalas i minst tolv månader?
export const runway = (c, extra = 0) => { const h = c.hist.slice(-6), m = h.length ? h.reduce((a, x) => a + x.core, 0) / h.length : 0; return K.avail(c) + extra + 12 * Math.min(0, m); };
export function venueReq(W, c, v) {
  const V = VENUES[v], D = W.day, fin = c.staff.find(s => s.role === 'ekonom'), ext = c.board || [], own = Object.values(c.members).filter(m => m.board).length, all = own + ext.length, val = valuation(W, c), q = 90;
  return [
    ['Publikt aktiebolag med minst 500 000 kr i aktiekapital', !!c.publ && -K.acc(c, 2081) >= 500000, c.publ ? '' : 'Fattas: besluta om publikt bolag'],
    ['Auktoriserad revisor', !!c.auditor, ''], [`Styrelse med minst ${V.board} ledamöter`, all >= V.board, `${all} i dag`], [`Minst ${V.indep} oberoende`, ext.length >= V.indep, `${ext.length} i dag`],
    ['Styrelse och ekonomiansvarig på plats i tre månader', ext.length >= V.indep && ext.slice(0, V.indep).every(b => D - b.since >= q) && !!fin && D - (fin.since ?? D) >= q, fin ? '' : 'Anställ en ekonom'],
    V.reports ? [`Årsredovisningar för ${V.reports} år`, c.reports.length >= V.reports, `${c.reports.length} klara`] : V.one ? ['Minst en finansiell rapport', c.hist.length >= 3 || c.reports.length > 0, ''] : ['Finansiell information enligt K3 eller IFRS', c.hist.length >= 3, `${c.hist.length} månader bokförda`],
    V.months ? [`Verksamhet i minst ${V.months} månader`, c.hist.length >= V.months, `${c.hist.length} månader`] : v === 'main' ? ['Tydlig strategi och pågående verksamhet', c.hist.length >= 6, ''] : null,
    ['Pengar för minst tolv månader', runway(c) > 0, `${kr(Math.max(0, runway(c)))} i marginal. Nya pengar från erbjudandet räknas också`, 1],
    V.cap ? [`Börsvärde minst 1 miljon euro`, val >= V.cap(W), `Uppskattat ${kr(val)}`] : null,
    ['Lämplighet: inga förfallna skulder eller obestånd', !c.bad && !c.bills.some(b => b.late) && !c.decls.some(d => d.w) && c.rep >= 35, ''],
    c.vh ? ['Verklig huvudman anmäld', !!c.vh.done, ''] : null,
  ].filter(Boolean).map(([t, ok, d, soft]) => ({ t, ok: !!ok, d: d || '', soft: !!soft }));
}
export const spreadText = (W, v) => `Efter erbjudandet: minst ${VENUES[v].float} % i allmän ägo${v === 'main' ? ' (eller 10 % om de är värda minst 50 miljoner euro)' : ''} och ${VENUES[v].holders} aktieägare med minst ${kr(R(VENUES[v].min(W)))} var.`;
// Andel i allmän ägo: ägare under 10 procent som inte sitter i styrelse eller ledning
export function publicFloat(c) { const T = K.totalShares(c); let n = c.owners.public || 0; for (const [h, q] of Object.entries(c.owners)) if (h !== 'public' && q / T < .1 && !(h[0] === 'p' && (c.members[h.slice(2)]?.board || c.members[h.slice(2)]?.role === 'vd'))) n += q; return n / T * 100; }
