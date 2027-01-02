// Server: konton (mejl + lösenord), en Durable Object per värld och realtid via WebSocket.
// Varje värld körs i exakt ett objekt, så alla ekonomiska händelser sker i tur och ordning och sparas i en transaktion.
import { DurableObject } from 'cloudflare:workers';
import { createWorld, step, perform, view, addPlayer, removePlayer, GameError, applyQuotes, manualQuotes, unhalt, isOpen } from './engine/index.js';
import { fetchQuotes } from './quotes.js';
import { CFG } from './engine/config.js';
import { visible } from './engine/core.js';

const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashPw(pw, salt) { let k = new TextEncoder().encode(pw); for (let i = 0; i < 4; i++) { const key = await crypto.subtle.importKey('raw', k, 'PBKDF2', false, ['deriveBits']); k = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt + i), iterations: 100000 }, key, 256)); } return hex(k); }
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const SESSION = 60 * 86400e3, cookie = (t, secure, age = SESSION / 1000) => `bw=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), secure = u.protocol === 'https:', tok = /(?:^|;\s*)bw=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '')?.[1], acc = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main')), world = m => env.WORLD.get(env.WORLD.idFromName(m));
    const live = env.LIVE_OPEN === 'true', mode = u.searchParams.get('world') === 'LIVE' && live ? 'LIVE' : 'DEMO';
    if (!u.pathname.startsWith('/api/') && u.pathname !== '/ws') return env.ASSETS.fetch(req);
    // Skydd mot anrop från andra webbplatser
    const o = req.headers.get('origin'); if ((req.method !== 'GET' || u.pathname === '/ws') && o !== u.origin) return json({ error: 'Otillåten källa.' }, 403);
    try {
      if (u.pathname === '/ws') { if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'WebSocket krävs.' }, 426); const me = tok && await acc.session(tok); if (!me) return json({ error: 'Logga in igen.' }, 401); const h = new Headers(req.headers); h.set('x-user', me.id); h.set('x-nick', encodeURIComponent(me.nick)); h.set('x-admin', me.admin ? '1' : '0'); h.set('x-owner', me.owner ? '1' : '0'); h.set('x-mode', mode); h.set('x-sess', await sha(tok)); h.delete('cookie'); return world(mode).fetch(new Request(req.url, { headers: h })); }
      if (u.pathname === '/api/me') { const me = tok && await acc.session(tok); return json({ me: me || null, live }); }
      if (u.pathname === '/api/kurser') return json(live ? await world('LIVE').market() : { on: false });
      if (req.method !== 'POST') return json({ error: 'Finns inte.' }, 404); if (+(req.headers.get('content-length') || 0) > 4000) return json({ error: 'För stor begäran.' }, 413);
      const b = await req.json().catch(() => null); if (!b || typeof b !== 'object') return json({ error: 'Ogiltig begäran.' }, 400); const ip = req.headers.get('cf-connecting-ip') || 'lokal';
      if (u.pathname === '/api/register' || u.pathname === '/api/login') { const r = await (u.pathname.endsWith('register') ? acc.register(b, ip) : acc.login(b, ip)); return r.error ? json(r, r.status || 400) : json({ me: r.me }, 200, { 'set-cookie': cookie(r.token, secure) }); }
      if (!tok) return json({ error: 'Logga in först.' }, 401);
      if (u.pathname === '/api/logout') { await acc.logout(tok); const s = await sha(tok); await Promise.all((live ? ['DEMO', 'LIVE'] : ['DEMO']).map(m => world(m).kick(null, s))); return json({ ok: 1 }, 200, { 'set-cookie': cookie('', secure, 0) }); }
      if (u.pathname === '/api/password') { const r = await acc.password(tok, b, ip); if (r.ok) await Promise.all((live ? ['DEMO', 'LIVE'] : ['DEMO']).map(m => world(m).kick(r.id, null, r.keep))); return json(r.ok ? { ok: 1 } : r, r.error ? 400 : 200); }
      if (u.pathname === '/api/delete') { const r = await acc.remove(tok, b, ip); if (r.error) return json(r, 400); await Promise.all((live ? ['DEMO', 'LIVE'] : ['DEMO']).map(m => world(m).forget(m, r.id))); return json({ ok: 1 }, 200, { 'set-cookie': cookie('', secure, 0) }); }
      return json({ error: 'Finns inte.' }, 404);
    } catch (e) { console.error(e?.stack || e); return json({ error: 'Något gick fel på servern. Försök igen.' }, 500); }
  },
};

// ---------- konton ----------
export class Accounts extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.hits = new Map(); this.sql.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, nick TEXT NOT NULL, nickl TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, exp INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS s_uid ON sessions(uid);`); }
  limit(k, n, ms) { const now = Date.now(); if (this.hits.size > 5000) for (const [x, v] of this.hits) if (v.at(-1) < now - 3600e3) this.hits.delete(x); const l = (this.hits.get(k) || []).filter(t => t > now - ms); if (l.length >= n) return false; l.push(now); this.hits.set(k, l); return true; }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }
  async open(uid) { const t = rand(32); this.sql.exec('DELETE FROM sessions WHERE exp<?', Date.now()); this.sql.exec('INSERT INTO sessions VALUES(?,?,?)', await sha(t), uid, Date.now() + SESSION); return t; }
  async register(b, ip) {
    const email = String(b.email || '').trim().toLowerCase(), nick = String(b.nick || '').trim(), pw = String(b.password || ''); if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 150) return { error: 'Skriv en giltig mejladress.' }; if (!/^[\p{L}\p{N}_ -]{3,20}$/u.test(nick)) return { error: 'Spelarnamnet ska vara 3–20 tecken: bokstäver, siffror, mellanslag, - eller _.' }; if (pw.length < 8 || pw.length > 200) return { error: 'Lösenordet måste ha minst 8 tecken.' };
    if (!this.limit('r' + ip, 8, 3600e3)) return { error: 'För många nya konton från samma nätverk. Försök igen om en stund.', status: 429 }; if (this.one('SELECT 1 FROM users WHERE email=?', email)) return { error: 'Det finns redan ett konto med den mejladressen. Logga in i stället.' }; if (this.one('SELECT 1 FROM users WHERE nickl=?', nick.toLowerCase())) return { error: 'Spelarnamnet är upptaget.' };
    const salt = rand(16), hash = await hashPw(pw, salt), id = 'u' + rand(8), admin = this.env.ADMIN_EMAIL && email === this.env.ADMIN_EMAIL.toLowerCase() ? 1 : 0; try { this.sql.exec('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)', id, email, nick, nick.toLowerCase(), salt, hash, admin, Date.now()); } catch { return { error: 'Mejladressen eller spelarnamnet hann bli upptaget.' }; } return { token: await this.open(id), me: this.pub({ id, nick, email, admin }) };
  }
  async login(b, ip) { const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '').slice(0, 200); if (!this.limit('l' + ip, 20, 600e3) || !this.limit('e' + email.slice(0, 150), 10, 600e3)) return { error: 'För många försök. Vänta tio minuter.', status: 429 }; const u = this.one('SELECT * FROM users WHERE email=?', email), h = await hashPw(pw, u?.salt || 'x'); if (!u || !same(h, u.hash)) return { error: 'Fel mejladress eller lösenord.', status: 401 }; return { token: await this.open(u.id), me: this.pub(u) }; }
  async session(t) { const u = this.one('SELECT u.id,u.nick,u.email,u.admin FROM sessions s JOIN users u ON u.id=s.uid WHERE s.h=? AND s.exp>?', await sha(t), Date.now()); return u ? this.pub(u) : null; }
  // Ägaren är kontot med spelarnamnet i OWNER_NICK. Spelarnamn är unika. Bara ägaren kan lägga in kurser.
  pub(u) { return { id: u.id, nick: u.nick, email: u.email, admin: !!u.admin, owner: !!this.env.OWNER_NICK && u.nick.toLowerCase() === this.env.OWNER_NICK.toLowerCase() }; }
  async logout(t) { this.sql.exec('DELETE FROM sessions WHERE h=?', await sha(t)); }
  async check(t, pw, ip) { const s = await this.session(t); if (!s) return null; if (!this.limit('c' + s.id, 8, 600e3)) return null; const u = this.one('SELECT * FROM users WHERE id=?', s.id); return same(await hashPw(String(pw || '').slice(0, 200), u.salt), u.hash) ? u : null; }
  async password(t, b, ip) { const u = await this.check(t, b.password, ip); if (!u) return { error: 'Fel nuvarande lösenord.' }; const n = String(b.next || ''); if (n.length < 8 || n.length > 200) return { error: 'Det nya lösenordet måste ha minst 8 tecken.' }; const salt = rand(16), h = await hashPw(n, salt), keep = await sha(t); this.sql.exec('UPDATE users SET salt=?,hash=? WHERE id=?', salt, h, u.id); this.sql.exec('DELETE FROM sessions WHERE uid=? AND h<>?', u.id, keep); return { ok: 1, id: u.id, keep }; }
  async remove(t, b, ip) { const u = await this.check(t, b.password, ip); if (!u) return { error: 'Fel lösenord.' }; this.sql.exec('DELETE FROM sessions WHERE uid=?', u.id); this.sql.exec('DELETE FROM users WHERE id=?', u.id); return { id: u.id }; }
}

// ---------- världen ----------
const SKIP = ['players', 'companies', '_vouchers', '_audit', '_ev'];
export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.cache = new Map(); this.timer = null; this.saved = 0; this.W = null;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS entities(k TEXT PRIMARY KEY, j TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS vouchers(cid TEXT NOT NULL, n INTEGER NOT NULL, day INTEGER NOT NULL, t TEXT NOT NULL, l TEXT NOT NULL, ref TEXT, by TEXT, PRIMARY KEY(cid,n)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY, day INTEGER, who TEXT, what TEXT);
      CREATE TABLE IF NOT EXISTS done(k TEXT PRIMARY KEY, r TEXT, at INTEGER) WITHOUT ROWID;
      CREATE TRIGGER IF NOT EXISTS v_del BEFORE DELETE ON vouchers WHEN (SELECT COUNT(*) FROM entities WHERE k='resetting')=0 BEGIN SELECT RAISE(ABORT,'Verifikationer kan inte raderas'); END;
      CREATE TRIGGER IF NOT EXISTS v_upd BEFORE UPDATE OF cid,n,day,t,l,ref ON vouchers BEGIN SELECT RAISE(ABORT,'Verifikationer kan inte ändras'); END;`);
  }
  load(mode) {
    if (this.W) return; const rows = this.sql.exec("SELECT k,j FROM entities WHERE k<>'resetting'").toArray(); if (!rows.length) { this.W = createWorld(mode, crypto.getRandomValues(new Int32Array(1))[0]); this.save(); }
    else { const W = { players: {}, companies: {}, _vouchers: [], _audit: [], _ev: [] }; for (const { k, j } of rows) { this.cache.set(k, j); const o = JSON.parse(j); if (k[0] === 'p') W.players[k.slice(2)] = o; else if (k[0] === 'c') W.companies[k.slice(2)] = o; else Object.assign(W, o); } for (const c of Object.values(W.companies)) for (const e of ['evAt']) if (c[e] === null) c[e] = 0; this.W = W; }
    const on = new Set(this.ctx.getWebSockets().map(s => s.deserializeAttachment()?.id)); for (const p of Object.values(this.W.players)) if (!p.bot) p.on = on.has(p.id); this.catchUp(); this.schedule();
  }
  // Sparar bara det som ändrats, allt i samma transaktion
  // Riktiga kurser: högst en hämtning per intervall, och bara när den svenska börsen har öppet (plus en stund efter stängning)
  // Öppen status för kurshämtningen. Visar inga kurser.
  async market() { this.load('LIVE'); this.schedule(); await this.quotes(); const s = this.W.se; return { on: this.env.QUOTES !== 'off', antal: Object.keys(s?.q || {}).length, hamtad: s?.at || null, senaste: Math.max(0, ...Object.values(s?.q || {}).map(q => q.ts)) || null, fel: s?.err ? s.why || s.err : null }; }
  async quotes() {
    const W = this.W; if (W?.mode !== 'LIVE' || !W.se || this.qb || this.env.QUOTES === 'off') return; const now = Date.now(), gap = Math.max(1, Number(this.env.QUOTES_MINUTES) || 5) * 60000 * (W.se.err ? 12 : 1); // efter ett fel väntar servern en timme
    if (now - (W.se.try || 0) < gap || !(isOpen(now) || isOpen(now - 1800000) || !Object.keys(W.se.q).length)) return;
    W.se.try = now; this.qb = true; try { const r = await fetchQuotes(W.se.file); applyQuotes(this.W, r.quotes, 'Nasdaq', Date.now()); this.W.se.file = r.last; this.save(); this.push(); } catch (e) { console.error('Kurser', String(e?.message || e)); this.W.se.err = 'Kurserna kunde inte hämtas just nu.'; this.W.se.why = String(e?.message || e).slice(0, 120); } finally { this.qb = false; }
  }
  save() {
    const W = this.W, now = new Map(); now.set('w', JSON.stringify(Object.fromEntries(Object.entries(W).filter(([k]) => !SKIP.includes(k))))); for (const p of Object.values(W.players)) now.set('p:' + p.id, JSON.stringify(p)); for (const c of Object.values(W.companies)) now.set('c:' + c.id, JSON.stringify(c));
    this.ctx.storage.transactionSync(() => { for (const [k, j] of now) if (this.cache.get(k) !== j) this.sql.exec('INSERT INTO entities VALUES(?,?) ON CONFLICT(k) DO UPDATE SET j=excluded.j', k, j); for (const k of this.cache.keys()) if (!now.has(k)) this.sql.exec('DELETE FROM entities WHERE k=?', k); for (const v of W._vouchers) this.sql.exec('INSERT INTO vouchers VALUES(?,?,?,?,?,?,?)', v.cid, v.n, v.day, v.t, JSON.stringify(v.l), v.ref, v.by); for (const a of W._audit) this.sql.exec('INSERT INTO audit_logs(day,who,what) VALUES(?,?,?)', a.day, a.who, a.what); });
    W._vouchers = []; W._audit = []; this.cache = now; this.saved = Date.now();
  }
  online() { return this.ctx.getWebSockets().filter(s => s.readyState === 1); }
  catchUp() { // räknar ikapp världen efter verklig tid
    const W = this.W, g = CFG[W.mode], now = Date.now(); let n = Math.floor((now - W.real) / g.stepMs); if (n <= 0) return 0; if (W.mode === 'DEMO') { if (n > 8) { n = Math.min(g.emptySteps, n); W.real = now; } else W.real += n * g.stepMs; } else { n = Math.min(n, 2000); W.real = n === 2000 ? now : W.real + n * g.stepMs; } for (let i = 0; i < n; i++) this.safeStep(); return n;
  }
  safeStep() { this.W.now = Date.now(); const snap = structuredClone(this.W); try { step(this.W); } catch (e) { console.error('Steg misslyckades', e?.stack || e); this.W = snap; this.W.n++; this.W.seed = (this.W.seed + 7919) | 0; } }
  schedule() { const g = CFG[this.W.mode]; if (this.online().length) { if (!this.timer) this.timer = setInterval(() => this.tick(), Math.min(g.stepMs, 2000)); this.ctx.storage.getAlarm().then(a => { if (a === null) this.ctx.storage.setAlarm(Date.now() + 60000); }); } else { clearInterval(this.timer); this.timer = null; this.ctx.storage.setAlarm(Date.now() + g.emptyEveryMs); } }
  async alarm() { const r = this.sql.exec("SELECT j FROM entities WHERE k='w'").toArray()[0]; if (!r) return; this.load(JSON.parse(r.j).mode); this.catchUp(); await this.quotes(); this.save(); this.schedule(); if (this.online().length) await this.ctx.storage.setAlarm(Date.now() + 60000); }
  tick() { try { if (!this.online().length) { this.save(); return this.schedule(); } this.quotes(); if (this.catchUp()) { this.push(); if (Date.now() - this.saved > 20000) this.save(); } } catch (e) { console.error(e?.stack || e); } }
  push(only) { const views = new Map(); for (const s of this.online()) { const a = s.deserializeAttachment(); if (only && a.id !== only) continue; if (!this.W.players[a.id]) continue; let v = views.get(a.id); if (!v) { v = Object.entries(view(this.W, a.id)).map(([k, x]) => [k, JSON.stringify(x)]); views.set(a.id, v); } const last = s.last ||= {}, d = v.filter(([k, j]) => last[k] !== j); if (!d.length) continue; for (const [k, j] of d) last[k] = j; try { s.send(`{"v":{${d.map(([k, j]) => JSON.stringify(k) + ':' + j).join(',')}}}`); } catch {} } }
  async fetch(req) {
    const H = req.headers, id = H.get('x-user'), nick = decodeURIComponent(H.get('x-nick')); this.load(H.get('x-mode')); const mine = this.online().filter(s => s.deserializeAttachment().id === id); if (mine.length >= 5) mine[0].close(4008, 'För många fönster');
    const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); server.serializeAttachment({ id, nick, admin: H.get('x-admin') === '1', owner: H.get('x-owner') === '1', sess: H.get('x-sess') }); const isNew = !this.W.players[id]; addPlayer(this.W, id, nick).on = true; if (isNew) this.save(); this.schedule(); this.push(id); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(s, raw) {
    const a = s.deserializeAttachment(); if (typeof raw !== 'string' || raw.length > (a.owner ? 120000 : 6000)) return s.close(1009, 'För stort'); if (raw === 'ping') return s.send('{"pong":1}'); let m; try { m = JSON.parse(raw); } catch { return; } const re = o => { try { s.send(JSON.stringify({ r: m.id, ...o })); } catch {} };
    if (typeof m?.id !== 'string' || !/^[\w-]{8,40}$/.test(m.id)) return; this.b ||= new Map(); const b = this.b.get(a.id) || { n: 25, t: Date.now() }; b.n = Math.min(25, b.n + (Date.now() - b.t) / 200); b.t = Date.now(); this.b.set(a.id, b); if (b.n < 1) return re({ error: 'Lugn, för många klick på en gång.' }); b.n--;
    this.load('DEMO'); if (!this.W.players[a.id]) return re({ error: 'Ladda om sidan.' });
    if (m.a === 'ledger') { const c = this.W.companies[m.p?.cid]; if (!c || !visible(this.W, a.id, c)) return re({ error: 'Ingen behörighet.' }); this.save(); const n = Number.isInteger(m.p.before) ? m.p.before : 1e9; return re({ ok: { rows: this.sql.exec('SELECT n,day,t,l,ref,by FROM vouchers WHERE cid=? AND n<? ORDER BY n DESC LIMIT 40', c.id, n).toArray().map(v => ({ ...v, l: JSON.parse(v.l) })) } }); }
    if (m.a === 'resetWorld') { if (!a.admin) return re({ error: 'Bara administratören kan återställa hela demovärlden.' }); if (this.W.mode !== 'DEMO') return re({ error: 'LIVE kan inte återställas.' }); this.reset(); return re({ ok: {} }); }
    if (m.a === 'restart') { if (this.W.mode !== 'DEMO') return re({ error: 'Går bara i DEMO.' }); removePlayer(this.W, a.id); addPlayer(this.W, a.id, a.nick); this.save(); this.push(); return re({ ok: {} }); }
    if (m.a === 'uploadQuotes' || m.a === 'unhalt') { if (!a.owner) return re({ error: 'Bara spelets ägare kan lägga in kurser.' }); if (this.W.mode !== 'LIVE') return re({ error: 'Går bara i LIVE.' }); const snap = structuredClone(this.W); try { const r = m.a === 'unhalt' ? unhalt(this.W, String(m.p?.sym)) : manualQuotes(this.W, m.p?.quotes, Date.now()); this.save(); re({ ok: r }); this.push(); } catch (e) { this.W = snap; if (!(e instanceof GameError)) console.error(e?.stack || e); re({ error: e instanceof GameError ? e.message : 'Kurserna kunde inte läggas in. Inget har ändrats.' }); } return; }
    // Idempotens: samma id utförs aldrig två gånger, inte ens efter en omstart
    const key = a.id + ':' + m.id, old = this.sql.exec('SELECT r FROM done WHERE k=?', key).toArray()[0]; if (old) return re(JSON.parse(old.r)); const snap = structuredClone(this.W); this.W.now = Date.now();
    try { const ok = perform(this.W, a.id, m.a, m.p || {}), r = { ok }; this.ctx.storage.transactionSync(() => { this.sql.exec('INSERT INTO done VALUES(?,?,?)', key, JSON.stringify(r), Date.now()); this.save(); }); if (Math.random() < .01) this.sql.exec('DELETE FROM done WHERE at<?', Date.now() - 86400e3); re(r); this.push(); }
    catch (e) { this.W = snap; if (!(e instanceof GameError)) console.error(m.a, e?.stack || e); re({ error: e instanceof GameError ? e.message : 'Något gick fel. Inget har ändrats.' }); }
  }
  reset() { const ps = Object.values(this.W.players).filter(p => !p.bot).map(p => [p.id, p.nick, p.on]); this.ctx.storage.transactionSync(() => { this.sql.exec("INSERT OR REPLACE INTO entities VALUES('resetting','1')"); this.sql.exec('DELETE FROM vouchers'); this.sql.exec('DELETE FROM entities'); this.sql.exec('DELETE FROM done'); this.sql.exec('DELETE FROM audit_logs'); }); this.cache.clear(); this.W = createWorld('DEMO', crypto.getRandomValues(new Int32Array(1))[0]); for (const [id, n, on] of ps) addPlayer(this.W, id, n).on = on; this.save(); this.push(); }
  async webSocketClose(s, code) { try { s.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} this.left(s); }
  async webSocketError(s) { this.left(s); }
  left(s) { if (!this.W) return; const a = s.deserializeAttachment(); if (!this.online().some(x => x !== s && x.deserializeAttachment().id === a.id) && this.W.players[a.id]) this.W.players[a.id].on = false; if (!this.online().filter(x => x !== s).length) { this.save(); clearInterval(this.timer); this.timer = null; this.ctx.storage.setAlarm(Date.now() + CFG[this.W.mode].emptyEveryMs); } }
  async kick(id, sess, keep) { for (const s of this.ctx.getWebSockets()) { const a = s.deserializeAttachment(); if ((id && a.id === id && a.sess !== keep) || (sess && a.sess === sess)) s.close(4001, 'Utloggad'); } }
  async forget(mode, id) { this.load(mode); await this.kick(id, null, ''); const n = removePlayer(this.W, id); if (n) this.sql.exec("UPDATE vouchers SET by='Borttagen spelare' WHERE by=?", n); if (n) this.sql.exec("UPDATE audit_logs SET who=CASE WHEN who=? THEN 'Borttagen spelare' ELSE who END, what=replace(what,?,'Borttagen spelare')", n, n); this.save(); this.push(); }
}
