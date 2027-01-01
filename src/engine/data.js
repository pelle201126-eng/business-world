export const ACCOUNTS = {
  1110: 'Byggnader', 1220: 'Inventarier', 1229: 'Ack. avskrivningar', 1350: 'Andelar i andra företag', 1460: 'Lager', 1480: 'Förskott till leverantörer',
  1510: 'Kundfordringar', 1630: 'Skattekonto', 1790: 'Förutbetalda kostnader', 1930: 'Företagskonto', 2013: 'Egna uttag', 2081: 'Aktiekapital', 2091: 'Balanserat resultat', 2093: 'Erhållna tillskott', 2097: 'Överkursfond',
  2350: 'Banklån', 2440: 'Leverantörsskulder', 2512: 'Beräknad skatt', 2518: 'Betald preliminärskatt', 2611: 'Utgående moms 25 %', 2641: 'Ingående moms', 2650: 'Momsredovisning', 2710: 'Personalskatt', 2731: 'Arbetsgivaravgifter', 2999: 'OBS-konto (ej konterat)',
  3001: 'Försäljning', 3040: 'Försäljning tjänster', 3911: 'Hyresintäkter', 3970: 'Vinst vid avyttring', 3990: 'Övriga intäkter', 4010: 'Kostnad sålda varor', 4990: 'Lagersvinn', 5010: 'Lokalhyra', 5170: 'Fastighetskostnader',
  5410: 'Förbrukningsinventarier', 5420: 'Programvaror', 5615: 'Leasing', 5710: 'Frakter', 5810: 'Resekostnader', 5910: 'Marknadsföring', 6110: 'Kontorsmaterial', 6351: 'Kundförluster', 6530: 'Redovisning & rådgivning', 6570: 'Bankkostnader', 6580: 'Juridik', 6990: 'Övriga kostnader',
  7010: 'Löner', 7510: 'Arbetsgivaravgifter', 7830: 'Avskrivningar', 7970: 'Förlust vid avyttring', 8210: 'Utdelning på andelar', 8310: 'Ränteintäkter', 8410: 'Räntekostnader', 8910: 'Skatt på årets resultat',
};
export const INDUSTRIES = {
  ehandel: { n: 'E-handel', m: 5, sells: 'goods' }, elektronik: { n: 'Elektronik', m: 5.5, sells: 'goods' }, detaljhandel: { n: 'Detaljhandel', m: 4.5, sells: 'goods' }, import: { n: 'Import och export', m: 4.5, sells: 'goods' },
  tillverkning: { n: 'Tillverkning', m: 5.5, sells: 'made' }, konsult: { n: 'Konsultverksamhet', m: 4.5, sells: 'service' }, programvara: { n: 'Programvara', m: 5.5, sells: 'service' }, logistik: { n: 'Logistik', m: 4.5, sells: 'service' },
  fastigheter: { n: 'Fastigheter', m: 6, sells: 'none' }, holding: { n: 'Holding och investeringar', m: 5, sells: 'none' },
};
// c=inköpspris, p=normalt utpris exkl. moms, d=efterfrågan per dag i Sverige, f=frakt per st, r=returrisk
const G = (n, cat, c, p, d, f, r, t = 'good') => ({ n, cat, c, p, d, f, r, t });
export const PRODUCTS = {
  horlurar: G('Trådlösa hörlurar', 'Elektronik', 180, 449, 90, 25, .07), laddare: G('Snabbladdare', 'Elektronik', 60, 169, 150, 18, .04), klocka: G('Smartklocka', 'Elektronik', 620, 1290, 38, 29, .08), platta: G('Surfplatta', 'Elektronik', 1700, 2890, 20, 45, .06), hogtalare: G('Bluetooth-högtalare', 'Elektronik', 290, 649, 55, 35, .05),
  lampa: G('Designlampa', 'Hem', 240, 649, 42, 59, .06), bryggare: G('Kaffebryggare', 'Hem', 410, 899, 36, 69, .05), plad: G('Ullpläd', 'Hem', 190, 499, 40, 39, .04), skrivbord: G('Höj- och sänkbart skrivbord', 'Hem', 1900, 3690, 13, 290, .05),
  tshirt: G('Ekologisk t-shirt', 'Mode', 55, 199, 140, 15, .14), sneakers: G('Sneakers', 'Mode', 340, 849, 62, 39, .19), ryggsack: G('Ryggsäck', 'Mode', 210, 599, 48, 35, .08),
  matta: G('Yogamatta', 'Sport', 85, 269, 70, 29, .04), hantlar: G('Hantelset', 'Sport', 380, 849, 28, 95, .03), flaska: G('Stålflaska', 'Sport', 45, 159, 120, 18, .02),
  hudvard: G('Hudvårdsset', 'Skönhet', 120, 379, 75, 20, .05), fon: G('Hårfön', 'Skönhet', 330, 799, 32, 35, .06), byggsats: G('Byggsats för barn', 'Leksaker', 130, 349, 66, 29, .04), bradspel: G('Brädspel', 'Leksaker', 110, 299, 58, 29, .02),
  kaffe: G('Specialkaffe 1 kg', 'Livsmedel', 95, 219, 160, 25, .01), bar: G('Proteinbars 24-pack', 'Livsmedel', 130, 269, 120, 29, .01),
  tra: G('Råmaterial: virke', 'Råvaror', 70, 0, 0, 0, 0, 'raw'), metall: G('Råmaterial: metall', 'Råvaror', 110, 0, 0, 0, 0, 'raw'),
  stol: { ...G('Egentillverkad stol', 'Egen tillverkning', 0, 1190, 40, 89, .03, 'made'), raw: ['tra', 3], work: 1 }, hylla: { ...G('Egentillverkad hylla', 'Egen tillverkning', 0, 790, 52, 79, .03, 'made'), raw: ['tra', 2], work: .7 }, cykel: { ...G('Egentillverkad cykel', 'Egen tillverkning', 0, 6900, 12, 190, .03, 'made'), raw: ['metall', 9], work: 4 },
  konsulttimme: { ...G('Konsulttimme', 'Tjänster', 0, 950, 62, 0, 0, 'service'), ind: 'konsult' }, licens: { ...G('Programvarulicens (månad)', 'Tjänster', 12, 590, 62, 0, .01, 'service'), ind: 'programvara', work: .45 }, transport: { ...G('Transportuppdrag', 'Tjänster', 260, 1350, 48, 0, 0, 'service'), ind: 'logistik', work: 1.2 },
};
// lvl=prisnivå, lead=dagar, q=kvalitet, rel=pålitlighet, terms: pre=förskott, n30=faktura 30 dagar
const S = (n, land, lvl, lead, q, rel, terms, min, cats, desc) => ({ n, land, lvl, lead, q, rel, terms, min, cats, desc });
const ALL = ['Elektronik', 'Hem', 'Mode', 'Sport', 'Skönhet', 'Leksaker', 'Livsmedel'];
export const SUPPLIERS = {
  norrgross: S('Norrgross AB', 'SE', 1.12, 7, .78, .97, 'n30', 2000, ALL, 'Bred svensk grossist. Dyrare men trygg.'),
  tekpart: S('Tekpartner Kista', 'SE', 1.08, 7, .84, .96, 'n30', 4000, ['Elektronik'], 'Elektronikgrossist med svensk garanti.'),
  berliner: S('Berliner Handelshaus', 'DE', .98, 9, .82, .95, 'n30', 6000, ['Hem', 'Elektronik', 'Sport'], 'Stabil tysk partner med fakturabetalning.'),
  northwick: S('Northwick Supply', 'UK', .96, 10, .76, .91, 'pre', 5000, ['Mode', 'Skönhet', 'Sport'], 'Brittisk leverantör, tull tillkommer.'),
  shenlink: S('ShenLink Trading', 'CN', .72, 14, .66, .88, 'pre', 5000, ['Elektronik', 'Leksaker', 'Sport'], 'Lågt pris, lång leveranstid.'),
  goldport: S('Goldport Export', 'CN', .55, 13, .6, .6, 'pre', 4000, ALL, 'Extremt låga priser. Kort historik och få referenser.'),
  ningbo: S('Ningbo HomeWorks', 'CN', .74, 15, .74, .92, 'pre', 12000, ['Hem', 'Mode', 'Leksaker'], 'Fabrik med egen kvalitetskontroll.'),
  porto: S('Porto Têxtil', 'EU', .88, 11, .86, .94, 'pre', 6000, ['Mode', 'Hem'], 'Portugisisk textil med hög kvalitet.'),
  lapaz: S('La Paz Roasters', 'EU', .9, 9, .9, .95, 'n30', 3000, ['Livsmedel'], 'Rosteri och livsmedelsimport.'),
  westcoast: S('West Coast Brands', 'US', 1.0, 13, .92, .95, 'pre', 10000, ['Elektronik', 'Sport', 'Skönhet'], 'Starka varumärken, hög kvalitet, dollarpris.'),
  bergslag: S('Bergslagens Råvaror', 'SE', 1.05, 6, .85, .97, 'n30', 1500, ['Råvaror'], 'Svenskt virke och svensk metall.'),
  baltic: S('Baltic Materials', 'EU', .84, 10, .76, .9, 'pre', 4000, ['Råvaror'], 'Billigare råvaror, ojämn kvalitet.'),
};
export const COUNTRIES = {
  SE: { n: 'Sverige', cur: 'SEK', dem: 1, ship: 1, duty: 0, open: 0, wage: 1, price: 1, rule: 'Hemmamarknad.' }, DE: { n: 'Tyskland', cur: 'EUR', dem: 1.9, ship: 1.8, duty: 0, open: 45000, wage: 1.1, price: .98, rule: 'Hög returgrad och strikta konsumentregler.' },
  UK: { n: 'Storbritannien', cur: 'GBP', dem: 1.5, ship: 2.3, duty: .04, open: 50000, wage: 1.1, price: 1.04, rule: 'Tull och separat momsregistrering.' }, US: { n: 'USA', cur: 'USD', dem: 3.4, ship: 3.8, duty: .05, open: 140000, wage: 1.35, price: 1.12, rule: 'Stor marknad, produktansvar och hård konkurrens.' },
  CN: { n: 'Kina', cur: 'CNY', dem: 3, ship: 3.5, duty: .08, open: 170000, wage: .6, price: .86, rule: 'Kräver lokal partner och tillstånd.' }, EU: { n: 'Övriga Europa', cur: 'EUR', dem: 2.1, ship: 2.1, duty: 0, open: 60000, wage: .95, price: .95, rule: 'Flera språk och lokala regler.' },
};
export const BANKS = {
  nordvik: { n: 'Nordviksbanken', fee: 120, margin: 3.2, strict: 62, maxMul: 1.0, d: 'Försiktig storbank. Låg ränta till stabila bolag.' }, malar: { n: 'Mälarbanken', fee: 90, margin: 4.4, strict: 50, maxMul: 1.15, d: 'Balanserad företagsbank.' },
  fjord: { n: 'Fjordkredit', fee: 60, margin: 6.9, strict: 38, maxMul: 1.25, d: 'Accepterar mer risk till högre ränta.' }, eken: { n: 'Eken Sparbank', fee: 75, margin: 4.9, strict: 45, maxMul: .9, d: 'Lokal bank som gillar små företag.' },
};
export const ROLES = {
  saljare: { n: 'Säljare', w: 34000, d: 'Fler företagskunder och bättre konvertering.' }, ekonom: { n: 'Ekonom', w: 41000, d: 'Kan delegeras moms, kvitton och fakturor.' }, marknad: { n: 'Marknadsförare', w: 37000, d: 'Bättre kampanjer och varumärke.' },
  lager: { n: 'Lagerarbetare', w: 29000, d: 'Packar cirka 45 order per dag.' }, utvecklare: { n: 'Utvecklare', w: 48000, d: 'Levererar programvara och förbättrar webbshopen.' }, chef: { n: 'Chef', w: 56000, d: 'Höjer motivation och kan sköta händelser.' },
  logistiker: { n: 'Logistikansvarig', w: 40000, d: 'Snabbare leveranser och automatiska inköp.' }, jurist: { n: 'Jurist', w: 54000, d: 'Bättre utfall i tvister.' }, hr: { n: 'HR-ansvarig', w: 39000, d: 'Färre uppsägningar och billigare rekrytering.' },
  tekniker: { n: 'Medarbetare i produktion', w: 33000, d: 'Tillverkar, kör transporter eller utför konsulttimmar.' },
};
export const CAMPAIGNS = {
  google: { n: 'Google-annonser', c: 3000, days: 12, reach: .075, brand: .4, risk: .12, aud: 'Köpklara kunder' }, social: { n: 'Sociala medier', c: 2000, days: 15, reach: .05, brand: 1, risk: .25, aud: 'Unga vuxna' },
  influencer: { n: 'Influencer', c: 8000, days: 10, reach: .19, brand: 2.2, risk: .4, aud: 'Följare 18–35' }, mail: { n: 'E-postutskick', c: 600, days: 5, reach: .035, brand: .2, risk: .1, aud: 'Tidigare kunder' },
  trad: { n: 'Traditionell reklam', c: 25000, days: 25, reach: .26, brand: 4, risk: .2, aud: 'Bred allmänhet' }, pr: { n: 'PR', c: 6000, days: 20, reach: .07, brand: 3, risk: .45, aud: 'Press och opinion' }, sponsring: { n: 'Sponsring', c: 18000, days: 40, reach: .1, brand: 6, risk: .15, aud: 'Lokalsamhället' },
};
export const CHANNELS = { marknadsplats: { n: 'Marknadsplats', setup: 0, month: 0, fee: .12, vis: .05, d: 'Direkt igång. 12 % avgift.' }, webbshop: { n: 'Egen webbshop', setup: 2500, month: 350, fee: .02, vis: .07, d: 'Byggs på några sekunder i demo. 2 % kortavgift.' }, butik: { n: 'Fysisk butik', setup: 40000, month: 16000, fee: .01, vis: .17, d: 'Hög synlighet men dyr hyra.' } };
export const LEASES = { truck: { n: 'Truck och lagerhyllor', month: 2400, pack: 40 }, maskin: { n: 'Maskinlinje', month: 6900, prod: 14 }, skapbil: { n: 'Skåpbil', month: 3900, pack: 15, serv: 5 } };
export const FIRST = 'Anna Erik Sara Ali Maja Johan Lina Oskar Fatima Viktor Elsa Amir Karin Leo Nora Hugo Ida Samir Tove Emil Zahra Axel Moa Jonas'.split(' ');
export const LAST = 'Lindqvist Berg Hassan Nyström Ek Sandell Öberg Dahl Rahimi Wallin Falk Strand Holm Norén Kaya Ström'.split(' ');
export const CUSTOMERS = 'Lindgården Hotell|Västerås Kontorsservice|Friskverk Gym|Solsidans Skolor|Bolinder Bygg|Café Kardemumma|Nordan Event|Hamnstadens Kommun|Tallbacka Vård|Kvarnen Restauranger|Stjärnholm Konferens|Alvik Media|Granit Fastigheter|Polstjärnan Resor|Lagerkvist Butiker|Ekbacken Förskolor'.split('|');
export const CITIES = { Stockholm: 1.5, Göteborg: 1.2, Malmö: 1.1, Uppsala: 1.15, Knivsta: 1, Västerås: .85, Umeå: .9, Örebro: .85 };
export const PERSONAS = {
  forsiktig: { n: 'Försiktig', price: 1.04, risk: .2, skill: .6, grow: .6 }, aggressiv: { n: 'Aggressiv', price: .9, risk: .8, skill: .55, grow: 1.4 }, innovativ: { n: 'Innovativ', price: 1.1, risk: .6, skill: .7, grow: 1.2 },
  kostnad: { n: 'Kostnadsmedveten', price: .95, risk: .35, skill: .7, grow: .8 }, risk: { n: 'Riskbenägen', price: .97, risk: 1, skill: .5, grow: 1.5 }, dalig: { n: 'Dåligt skött', price: 1.05, risk: .6, skill: .2, grow: .7 },
};
export const AI_NAMES = 'Nordic Cart|Techlagret|Hemlyckan|Urban Nord|Prisjakt Direkt Handel|Fjällgods|Bästa Bordet|Lumen Living|Svale Sport|Kvist & Co|Blixtleverans Norden|Kodverket|Råd & Resultat|Glänta Skönhet|Lekhuset|Morgonrost'.split('|').map(n => n === 'Prisjakt Direkt Handel' ? 'Direktkompaniet' : n);
export const LISTED = [
  ['NRDK', 'Nordkraft Energi', 'Energi', 142, 11, 1.1], ['SVTK', 'Svartå Teknik', 'Teknik', 318, 9, 1.5], ['BRGB', 'Bergbanken', 'Bank', 96, 10, 1], ['HMFG', 'Hemfrid Bostäder', 'Fastighet', 58, 6, 1.3],
  ['LGST', 'Logistea Frakt', 'Logistik', 74, 7, 1.1], ['MDVK', 'Medviken Life', 'Medicin', 205, 8, .8], ['DGLX', 'Digilex Software', 'Teknik', 412, 7, 1.7], ['KONS', 'Konsumera Handel', 'Handel', 121, 9, .9],
];
export const KVITTON = [['Kvitto: pennor, pärmar och papper', 6110, 240], ['Kvitto: tågbiljett till kundmöte', 5810, 690], ['Kvitto: månadslicens designprogram', 5420, 349], ['Kvitto: annons i lokaltidning', 5910, 900], ['Kvitto: förpackningsvåg', 5410, 780], ['Kvitto: bokföringshjälp en timme', 6530, 1100], ['Kvitto: porto och paketfrakt', 5710, 310], ['Kvitto: bankavgift för kort', 6570, 150]];
