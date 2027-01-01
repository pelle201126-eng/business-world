# Business World

Ett företagsspel för flera spelare på webben. Alla börjar som privatpersoner med 25 000 kr i samma värld och delar kunder, banker, leverantörer, AI-konkurrenter och börs.

Alla myndigheter, banker och företag i spelet är påhittade eller simulerade. Inget skickas till riktiga myndigheter.

## Starta lokalt

Kräver Node 22 eller senare.

```bash
npm install
cp .env.example .dev.vars
npm run dev
```

Öppna adressen som visas i terminalen. Databasen skapas automatiskt i `.wrangler/`.

## Publicera på Cloudflare

Gratisplanen räcker för att börja. I Windows kan du dubbelklicka på `Publicera.bat`. Annars:

```bash
npx wrangler login
npm run deploy
```

Kommandot skriver ut spelets adress. Vill du kunna återställa hela demovärlden:

```bash
npx wrangler secret put ADMIN_EMAIL
```

Ange din mejladress och skapa sedan kontot i spelet direkt. Mejladresser verifieras inte, så den som registrerar adressen först får kontot.

## Miljövariabler

| Namn | Betydelse |
|---|---|
| `ADMIN_EMAIL` | Kontot som får återställa hela demovärlden |
| `LIVE_OPEN` | `true` öppnar LIVE-världen. Ändras i `wrangler.jsonc` |
| `QUOTES_KEY` | Nyckel till kurstjänsten (hemlighet). Utan den är handeln med riktiga aktier stängd |
| `QUOTES_PROVIDER` | Kurstjänst, just nu `eodhd` |
| `QUOTES_MINUTES` | Minuter mellan hämtningarna |

## DEMO och LIVE

Båda lägena kör samma spelmotor. Skillnaden ligger i `src/engine/config.js`.

- **DEMO:** en speldag är 4 sekunder. Registrering tar cirka 10 sekunder och en börsnotering några minuter. När alla ägare varit borta i två minuter pausas företaget, så att det inte går i konkurs över natten. Resten av världen fortsätter i långsam takt.
- **LIVE:** en speldag är ett dygn. Företag pausas aldrig. Spelaren byter värld högst upp i spelet och har skild ekonomi i de två världarna.

## Riktiga aktier

I LIVE kan spelare handla 43 svenska aktier för spelpengar. Kurserna hämtas från en extern tjänst när Stockholmsbörsen har öppet. En order görs på den första kursen som har satts *efter* att ordern lades, så att ingen kan utnyttja att kurserna är fördröjda. Spelet hittar aldrig på kurser för riktiga bolag.

```bash
npx wrangler secret put QUOTES_KEY
```

Kontrollera först att avtalet med kurstjänsten tillåter visning för andra. Utdelningar och automatisk hantering av aktiesplittar finns inte än. En aktie pausas om kursen ändras ovanligt mycket.

## Börsnotering

Kraven i `src/engine/venues.js` bygger på Nasdaq Nordic Main Market Rulebook (6 juni 2026), First North Growth Market Rulebook (1 augusti 2026) och Spotlights regelverk (3 april 2026). De är förenklade, och avgifterna är spelets egna. Spelet har inget samarbete med Nasdaq eller Spotlight.

## AI-spelare

Sju AI-spelare i `src/engine/bots.js` startar bolag, investerar i spelares aktiebolag och handlar aktier. De är märkta i spelet, följer samma regler som alla andra och kan gå i konkurs.

## Myndigheterna i spelet

Under **Myndigheter** finns Bolagsregistret och Skattekontoret, spelets egna versioner av Bolagsverket och Skatteverket. Stegen följer verkligheten i förenklad form:

- **Aktiebolag:** namnkontroll, ägare, styrelse och suppleant, bankintyg, stiftelseurkund, bolagsordning, registrering och anmälan av verklig huvudman inom fyra veckor.
- **Skatt:** samlad företagsregistrering, preliminär skatt, skattekonto, momsdeklaration (fält 05, 10, 48 och 49), arbetsgivardeklaration och inkomstdeklaration.

Utseendet är med flit eget och märkt som spel, så att sidorna inte kan förväxlas med de riktiga. Behåll den märkningen om du ändrar designen.

## Teknik

- **Klient:** Preact och vanlig CSS, byggd med esbuild.
- **Server:** Cloudflare Workers och Durable Objects med SQLite, WebSocket för realtid.
- **Språk:** JavaScript.

Det här ersätter Next.js, NestJS, PostgreSQL, Redis och BullMQ från den ursprungliga idén. Varje värld är ett enda objekt som utför allt i tur och ordning. Därför kan två köp aldrig krocka, och det behövs inga extra servrar.

| Fil | Innehåll |
|---|---|
| `src/worker.js` | Konton, sessioner, WebSocket, sparning |
| `src/engine/core.js` | Tidsmotor, dubbel bokföring, behörigheter |
| `src/engine/company.js` | Företag, ägare, omröstningar, konkurs |
| `src/engine/finance.js` | Bank, skatt, löner, bokslut |
| `client/portal.js` | Bolagsregistret och Skattekontoret |
| `src/engine/trade.js` | Leverantörer, försäljning, marknadsföring, personal |
| `src/engine/world.js` | Ekonomi, AI-företag, börs, fastigheter, företagsköp |
| `src/engine/events.js` | Händelserna |
| `src/quotes.js` | Hämtar riktiga kurser |

### Lägga till händelser

Lägg till en rad i `src/engine/events.js`. Kärnlogiken behöver inte ändras.

## Säkerhet

- Servern räknar ut alla belopp. Klienten skickar bara önskemål.
- Varje handling sparas i en transaktion och utförs högst en gång.
- Verifikationer kan inte ändras eller raderas, bara rättas.
- Lösenord sparas som PBKDF2-hash. Försök att logga in begränsas.

## Tester

```bash
npm test              # motor, bokföring, händelser, slumpmässiga handlingar
npm run test:online   # två spelare mot en riktig lokal server
```

## Inte klart

- Verifiering av mejladress och återställning av lösenord
- Lokala skattesystem och löner i andra länder
- Uppladdning av underlag
- Fler än de cirka 150 händelserna
