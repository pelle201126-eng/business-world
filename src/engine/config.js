// Tidsmotorns inställningar. DEMO och LIVE kör exakt samma motor – bara dessa värden skiljer.
// proc = [min, max] i sekunder. stepMs = hur ofta världen räknas fram, dt = hur många speldagar ett steg är.
const D = 86400;
export const CFG = {
  DEMO: {
    stepMs: 2000, dt: 0.5, dayMs: 4000, flushDays: 5, eventGap: [32, 65], eventTtl: 150, dormantMs: 120000,
    emptyEveryMs: 300000, emptySteps: 30,
    proc: {
      reg: [8, 14], kompl: [5, 9], bank: [12, 18], ftax: [15, 24], vat: [15, 24], emp: [10, 18], loan: [20, 32],
      nego: [15, 30], b2b: [15, 30], recruit: [20, 40], gig: [20, 30], ipo: [9, 15], ipoLong: [18, 28], market: [30, 50], reno: [40, 70],
      dispute: [15, 30], dd: [20, 35], shop: [10, 15], repost: [3, 3],
    },
    deliveryDayFactor: 1,
  },
  LIVE: {
    stepMs: 3600000, dt: 1 / 24, dayMs: 86400000, flushDays: 1, eventGap: [1.5 * D, 4 * D], eventTtl: 3 * D, dormantMs: Infinity,
    emptyEveryMs: 900000, emptySteps: 1,
    proc: {
      reg: [3 * D, 8 * D], kompl: [2 * D, 4 * D], bank: [3 * D, 7 * D], ftax: [5 * D, 20 * D], vat: [5 * D, 20 * D], emp: [3 * D, 10 * D], loan: [7 * D, 21 * D],
      nego: [2 * D, 6 * D], b2b: [7 * D, 21 * D], recruit: [14 * D, 35 * D], gig: [1 * D, 1 * D], ipo: [2 * D, 5 * D], ipoLong: [60 * D, 90 * D], market: [14 * D, 35 * D], reno: [30 * D, 60 * D],
      dispute: [7 * D, 20 * D], dd: [7 * D, 14 * D], shop: [2 * D, 4 * D], repost: [3600, 3600],
    },
    deliveryDayFactor: 1.6,
  },
};
export const START_CASH = 25000, VAT = 0.25, AG = 0.3142, CORP_TAX = 0.206, EF_TAX = 0.3, MIN_AB = 25000;
export const FEES = { AB: 1900, HB: 1500, EF: 0 };
