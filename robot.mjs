/* Strata robot. Reads public prices, applies the app's own rules (lib.mjs) and posts to one Discord channel.
   It only sends messages: it never trades and knows no account. Node 20 or newer, nothing to install. */
import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
import { makeStrata, SOURCE } from './lib.mjs';
import { sendDiscord, loadState, saveState, checkWebhook, isQuiet, syd, when, log, start } from './shared.mjs';
export { sendDiscord, loadState, saveState, isQuiet };

/* ---------------- settings ---------------- */
export const KINDS = ['cb', 'tr', 'wb'];            // calm breakout, 4h trend, weekly breakout (BTC). No scalps, no pumps: see README
const DAILY = 7 * 60 + 20, HOUR = 3600, DAY = 86400, FAIL_AFTER = 3 * HOUR, EARLY = 900, GOLD = 'HL:xyz:GOLD';
const MK = { BTCUSDT: ['BTC', 'BTC', 5], [GOLD]: ['gold', 'XAU', 4], ZECUSDT: ['ZEC', 'ZEC', 3], ETHUSDT: ['ETH', 'ETH', 4], SOLUSDT: ['SOL', 'SOL', 3] };   // name, symbol on Lighter, size decimals there
const nm = y => MK[y][0], NM = y => nm(y).toUpperCase(), sleep = ms => new Promise(r => setTimeout(r, ms));
const px = p => p.toLocaleString('en-US', { maximumFractionDigits: p >= 10000 ? 0 : p >= 1000 ? 1 : p >= 100 ? 2 : 3 });
const usd = v => '$' + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 20 ? 0 : 2 });

/* ---------------- public data ---------------- */
const TF = { '5m': 300, '1h': HOUR, '4h': 4 * HOUR, '1d': DAY }, BN = 'https://data-api.binance.vision', HL = 'https://api.hyperliquid.xyz/info', DV = 'https://data.binance.vision/data/futures/um/daily/metrics', DB = 'https://www.deribit.com/api/v2/public/get_volatility_index_data';
async function get(url, o = {}) {
  const host = new URL(url).host; let err; for (let k = 0; k < 3; k++) { try { const r = await fetch(url, { method: o.body ? 'POST' : 'GET', headers: o.body ? { 'Content-Type': 'application/json' } : {}, body: o.body ? JSON.stringify(o.body) : undefined, signal: AbortSignal.timeout(9000) });
      if (r.status === 404 && o.maybe) return null; if (!r.ok) { const e = new Error(`${host} answered ${r.status}`); e.final = [400, 403, 451].includes(r.status); throw e; } return o.raw ? Buffer.from(await r.arrayBuffer()) : await r.json(); } catch (e) { err = e; if (e.final) break; await sleep(700 * (k + 1) + Math.random() * 300); } }
  throw new Error(err.message.includes(host) ? err.message : `${host}: ${(err.cause && err.cause.code) || err.message}`); }
/* the same candles as the app: Binance spot for the coins, Hyperliquid for gold. The newest n, oldest first. If Binance doesn't answer, Hyperliquid's own prices for that coin */
export const spare = new Set();
export async function liveKlines(sym, tf, n) { if (/^HL:/.test(sym)) return candles(sym, tf, n); try { return await candles(sym, tf, n); } catch (e) { const B = await candles('HL:' + sym.replace('USDT', ''), tf, n); if (!spare.size) log(`${e.message}. Using Hyperliquid's prices instead`); spare.add(sym); return B; } }
async function candles(sym, tf, n) {
  const m = new Map(), now = Date.now(), add = (t, o, h, l, c, v) => m.set(t / 1000, { t: t / 1000, o: +o, h: +h, l: +l, c: +c, v: +v });
  if (/^HL:/.test(sym)) { n = Math.min(n, 5000); for (const r of await get(HL, { body: { type: 'candleSnapshot', req: { coin: sym.slice(3), interval: tf, startTime: now - n * TF[tf] * 1000, endTime: now } } })) add(r.t, r.o, r.h, r.l, r.c, r.v); }
  else { let end = null; for (let g = 0; g < 12 && m.size < n; g++) { const lim = Math.min(1000, n - m.size), a = await get(`${BN}/api/v3/klines?symbol=${sym}&interval=${tf}&limit=${lim}${end ? '&endTime=' + end : ''}`); if (!Array.isArray(a) || !a.length) break; for (const r of a) add(r[0], r[1], r[2], r[3], r[4], r[5]); if (a.length < lim) break; end = a[0][0] - 1; } }
  if (!m.size) throw new Error('no candles'); return [...m.values()].sort((a, b) => a.t - b.t).slice(-n); }
/* options fear, the app's own reading: where BTC's option prices stand within their last 90 days (0 = relaxed, 1 = scared) */
export async function liveFear(now) { const V = new Map(), hr = Math.floor(now / HOUR), end = now * 1000; let from = (hr - 2165) * HOUR * 1000; for (let g = 0; g < 4 && from < end; g++) { const to = Math.min(end, from + 990 * HOUR * 1000), j = await get(`${DB}?currency=BTC&resolution=3600&start_timestamp=${from}&end_timestamp=${to}`); for (const x of (j.result && j.result.data) || []) if (x[0] + HOUR * 1000 <= end) V.set(x[0], +x[4]); from = to; } const K = [...V.keys()].sort((a, b) => a - b).slice(-2160); if (K.length < 1500) return null; const v = V.get(K[K.length - 1]); return K.filter(t => V.get(t) <= v).length / K.length; }
/* are small traders long or short? The app reads this live from Binance futures, which GitHub can't reach. Binance also puts it online as one public file a day, so the robot's reading is 8 to 32 hours old.
   Kept per day: [hours, sum, sum of squares, last] of log(long / short) */
export async function liveCrowdDay(sym, day) { const z = await get(`${DV}/${sym}/${sym}-metrics-${day}.zip`, { raw: true, maybe: true }); return z ? crowdDay(unzip(z).toString('utf8')) : null; }
export function unzip(b) { const e = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), c = b.readUInt32LE(e + 16), m = b.readUInt16LE(c + 10), n = b.readUInt32LE(c + 20), h = b.readUInt32LE(c + 42), s = h + 30 + b.readUInt16LE(h + 26) + b.readUInt16LE(h + 28), d = b.subarray(s, s + n); return m === 0 ? d : zlib.inflateRawSync(d, { maxOutputLength: 5e6 }); }
export function crowdDay(csv) { const L = csv.trim().split('\n'), k = L[0].split(',').indexOf('count_long_short_ratio'); let n = 0, a = 0, b = 0, z = 0, zt = ''; for (const s of L.slice(1)) { const r = s.split(','), v = +r[k]; if (r[0].slice(14, 16) !== '00' || !(v > 0)) continue; const x = Math.log(v); n++; a += x; b += x * x; if (r[0] > zt) { zt = r[0]; z = x; } } return n >= 20 ? [n, +a.toFixed(5), +b.toFixed(5), +z.toFixed(5)] : null; }
const iso = t => new Date(t * 1000).toISOString().slice(0, 10);
/* where the newest reading stands against its last 30 days. null when it is missing or more than 3 days old (the app then takes the trade too).
   Small traders buy dips and sell rises, so the old reading is corrected for the price move since: priceAt(t) = price back then, px = price now.
   Checked on 230 days, 4 coins: same side as the app's live number 86% of the time (83% without the correction), after big moves 81% (74%) */
const LEAN = { BTCUSDT: -4, ETHUSDT: -2.5, SOLUSDT: -1.7, ZECUSDT: -1 };
export function crowdZ(D, now, y, priceAt, px) { const K = Object.keys(D || {}).sort().slice(-30); if (K.length < 25 || now - (Date.parse(K[K.length - 1] + 'T00:00Z') / 1000 + DAY) > 3 * DAY) return null; let n = 0, a = 0, b = 0; for (const k of K) { n += D[k][0]; a += D[k][1]; b += D[k][2]; } const m = a / n, sd = Math.sqrt((b - n * m * m) / (n - 1)); const day = K[K.length - 1], p0 = priceAt ? priceAt(Date.parse(day + 'T23:00Z') / 1000) : 0, fix = p0 > 0 && px > 0 ? (LEAN[y] || 0) * Math.log(px / p0) : 0; return sd > 0 ? (D[day][3] + fix - m) / sd : null; }
async function crowdUpdate(S, now, day) { const C = S.crowd = S.crowd || {}, jobs = [], was = JSON.stringify(C); for (const y of Object.keys(MK)) { if (y === GOLD) continue; const D = C[y] = C[y] || {}; for (let i = 30; i >= 1; i--) { const t = (Math.floor(now / DAY) - i) * DAY; if (now > t + DAY + 6.5 * HOUR && !D[iso(t)]) jobs.push([y, iso(t)]); } }
  let bad = 0; const run = async () => { while (jobs.length && bad < 6) { const [y, d] = jobs.shift(); try { const r = await day(y, d); if (r) C[y][d] = r; } catch (e) { if (++bad === 1) log('crowd file: ' + e.message); } } }; await Promise.all(Array.from({ length: 10 }, run)); for (const y of Object.keys(C)) for (const d of Object.keys(C[y]).sort().slice(0, -30)) delete C[y][d]; return JSON.stringify(C) !== was; }

/* ---------------- messages ---------------- */
const SIDE = s => (s > 0 ? 'LONG' : 'SHORT'), link = y => 'https://app.lighter.xyz/trade/' + MK[y][1];
/* the prices between which the app still says "good entry": [too late, failed] */
export function limits(q) { const sp = q.sp > 0 ? q.sp : q.entry; if (q.kind === 'cb') { const a = Math.abs(1 - q.stop / q.entry); return [sp * (1 + q.side * 0.5 * a), sp * (1 - q.side * 0.5 * a)]; } if (q.kind === 'tr') { const k = Math.abs(sp - q.stop); return [sp + q.side * 0.5 * k, q.stop + q.side * 0.3 * k]; } return [sp + q.side * 0.5 * Math.abs(q.entry - q.stop), null]; }
export function sizeOf(y, entry, stop, riskPct, account) { const k = 10 ** MK[y][2], qty = Math.floor(account * riskPct / 100 / Math.abs(entry - stop) * k + 1e-6) / k; return { qty, usd: qty * entry, risk: qty * Math.abs(entry - stop) }; }
/* open = the robot's other open ideas in this coin. Lighter holds one position per coin: same way = add, other way = close the old one first */
export function newText(L, y, q, r, account, open = []) {
  const [late, fail] = limits(q), up = q.side > 0, z = sizeOf(y, r.e, r.st, r.rp, account), end = L.setupEnd(q.kind, y), bar = q.kind === 'tr' ? 4 * HOUR : DAY, next = when((Math.floor(r.t / bar) + 1) * bar);
  const old = open.find(o => o.s !== r.s && !o.sw), more = open.find(o => o.s === r.s && !o.sw), its = o => `${SIDE(o.s)} from ${syd(o.t).day}`;
  return [`**${q.g === 2 ? 'A+ ' : ''}${SIDE(q.side)} ${NM(y)}**`,
    `${L.SNAMES[q.kind]}, ${L.holdOf(q.kind, y)}`,
    `${up ? 'Buy' : 'Sell'} near **${px(q.entry)}**`,
    `Stop **${px(q.stop)}**`,
    `Size **${z.qty} ${MK[y][1]}** (${usd(z.usd)})${z.usd < 10 ? ". Lighter's minimum is $10: round up or skip" : ''}`,
    `Risk **${usd(z.risk)}**`,
    `Skip if price is ${up ? 'above' : 'below'} **${px(late)}**${fail ? ` or ${up ? 'below' : 'above'} ${px(fail)}` : ''}`,
    end ? `Close it **${when(r.t + end)}** Sydney time${isQuiet(r.t + end) ? ', or at 8am when you are up' : ''}` : `Close it when ${q.kind === 'tr' ? 'the trend fades' : 'a day closes back through the 2-week range'}: I'll message you. Next check ${next} Sydney time`,
    r.sig && r.t - r.sig > 2 * HOUR ? `Signal came ${when(r.sig)}, still good to enter` : '',
    `Already hold ${nm(y)}? Same way: add. Other way: close it first.`,
    old ? `**Still in my ${its(old)}? Close all of it first.**` : more ? `Still in my ${its(more)}? Add this to it, and set this stop for ${z.qty} ${MK[y][1]} only.` : '',
    link(y)].filter(Boolean).join('\n'); }
const WHY = { time: 'Time is up', 'trend over': 'The 4h trend has faded', 'back inside': 'A day closed back through the 2-week range', stop: 'Price touched the stop' };
export function closeText(L, r, z, account, open = []) { const rest = open.filter(o => o !== r && o.y === r.y && o.s === r.s && !o.sw), n = sizeOf(r.y, r.e, r.st, r.rp, account).qty, res = r.s * (z.x - r.e) * n, stop = z.w === 'stop';
  return [`**${stop ? 'STOP HIT' : 'CLOSE'}: ${SIDE(r.s)} ${NM(r.y)}**`,
    `${WHY[z.w] || z.w}${z.w === 'time' ? '' : ' ' + when(z.t)} (${L.SNAMES[r.kind].toLowerCase()} from ${when(r.t)})`,
    r.sw ? `You were told to close it on ${syd(r.sw).day}, when the ${SIDE(-r.s)} came. Still have it? **Close it now.** Otherwise do nothing.`
      : `If you took it: **close ${rest.length ? `${n} ${MK[r.y][1]} of it` : 'it'} now**${stop ? ", if your stop hasn't done it yet" : ''}.${rest.length ? ` Keep the rest (${rest.map(o => L.SNAMES[o.kind].toLowerCase()).join(', ')}).` : ''}`,
    `${rest.length ? '' : `Size ${n} ${MK[r.y][1]}. `}In ${px(r.e)}, ${stop ? 'out' : 'now'} ${px(z.x)}: ${res < 0 ? 'minus' : 'plus'} ${usd(res)}`,
    link(r.y)].join('\n'); }
export function dailyText(L, S, now, wait, bad, fear) { wait = [...new Set(S.hold.map(([r]) => `close ${SIDE(r.s)} ${nm(r.y)}`).concat(wait.map(w => 'new ' + w)))]; const G = { calm: [], wild: [], none: [] }; for (const y of L.NPC) { const c = L.NP.v[y] && L.NP.v[y].cb; G[bad[y] || !c || c.rk == null ? 'none' : c.rk <= 0.5 ? 'calm' : 'wild'].push(nm(y)); }
  const open = S.open.filter(r => !r.sw).map(r => { const v = L.NP.v[r.y], e = L.setupEnd(r.kind, r.y), g = v && v.px > 0 ? r.s * (v.px / r.e - 1) * 100 : null; return `- ${SIDE(r.s)} ${NM(r.y)}, ${L.SNAMES[r.kind].toLowerCase()}${g == null ? '' : `, ${g < 0 ? 'down' : 'up'} ${Math.abs(g).toFixed(1)}%`}${e ? `, close ${when(r.t + e)}` : ", I'll say when to close"}`; });
  return [`**Good morning, the robot is alive.** ${syd(now).day}`, open.length ? `Open ideas:\n${open.join('\n')}` : 'Open ideas: none', wait.length ? `Waiting for 8am: ${wait.join(', ')}` : '',
    [['Calm', G.calm], ['Wild', G.wild], ['No data', G.none]].filter(x => x[1].length).map(x => `${x[0]}: ${x[1].join(', ')}`).join('. '), fear == null ? '' : `Options traders are ${fear > 0.7 ? 'scared' : fear > 0.5 ? 'a bit nervous' : 'relaxed'}`].filter(Boolean).join('\n'); }

/* ---------------- one run ---------------- */
export const EMPTY = { daily: '', open: [], done: [], hold: [], fail: {}, crowd: {} };
/* S = the robot's memory. c = { now, account, size, load(sym, tf, n), crowdDay(sym, day), fear(now), post(text, ping), save(S) }. For the tests also: Date, isQuiet(now), crowdZ(sym, now) */
export async function runOnce(S, c) {
  const { now } = c, quiet = (c.isQuiet || isQuiet)(now), bad = {}, cache = {}; let changed = false; const save = () => { changed = true; c.save(S); };
  /* candles: everything the app's own calculation will ask for, fetched side by side */
  const load = (y, tf, n) => { const k = y + tf; if (!cache[k] || cache[k].n < n) { const p = c.load(y, tf, n); p.catch(() => {}); cache[k] = { n, p }; } return cache[k].p.then(B => B.slice(-n), e => { bad[y] = e.message; throw e; }); };
  for (const y of Object.keys(MK)) for (const [tf, n] of [['4h', 1000], ['1h', 4500], ['1d', 60]]) if (tf !== '1d' || y !== GOLD) load(y, tf, n).catch(() => {});
  const app = { D: { loadKlines: load }, state: { sym: '' } }, L = makeStrata({ app, Date: c.Date, console: { warn() {}, log() {} } }), { NP, NPC, DXS } = L;
  if (c.crowdDay && await crowdUpdate(S, now, c.crowdDay)) save();
  for (const y of NPC) { app.state.sym = y; await L.npCalc(); const v = NP.v[y]; if (!bad[y] && !(v && v.trend && v.cb && v.cb.rk != null)) bad[y] = 'candles are old or missing'; if (DXS[y] && v) DXS[y].v = { at: now * 1000, px: v.px, h: { T: now, cr: { zl: c.crowdZ ? c.crowdZ(y, now, L) : crowdZ(S.crowd[y], now, y, t => (L.HB[y] && L.HB[y].get(t) || {}).o, v.px) } } }; if (bad[y]) log(`${nm(y)}: ${bad[y]}`); }
  /* 1. trades that are over. Between 1am and 8am their message waits: your stop on Lighter works all night */
  for (const r of [...S.open]) { const v = NP.v[r.y], from = Math.max(r.t - 300, r.lt || 0), n5 = Math.ceil((now - from) / 300) + 2, tf = n5 <= 1000 ? '5m' : '1h', sec = TF[tf], cut = L.slCut(r), w = Object.assign({}, r); let B = []; try { B = (await load(r.y, tf, Math.min(1000, Math.ceil((now - from) / sec) + 2))).filter(b => b.t + sec <= now); } catch (e) { log(`${nm(r.y)} ${tf}: ${e.message}`); }
    let z = B.length ? L.slWalk(w, B, cut) : null; r.lt = w.lt; if (!z && cut && now >= cut.t - EARLY && v && v.px > 0) z = { x: v.px, t: cut.t, w: cut.w }; if (!z || !(z.x > 0)) continue;
    if (z.w !== 'stop' && v && v.px > 0) z.x = v.px; if (quiet) S.hold.push([r, z]); else await c.post(closeText(L, r, z, c.account, S.open), true);
    S.open = S.open.filter(q => q !== r); S.done.push({ k: r.k, y: r.y, kind: r.kind, s: r.s, t: r.t, e: r.e, st: r.st, x: z.x, t1: z.t, w: z.w }); S.done = S.done.slice(-300); save(); log(`${quiet ? 'waits for 8am' : 'posted'}: close ${SIDE(r.s)} ${nm(r.y)} (${z.w})`); }
  if (!quiet) while (S.hold.length) { const [r, z] = S.hold[0]; await c.post(closeText(L, r, z, c.account, S.open), true); S.hold.shift(); save(); log(`posted: close ${SIDE(r.s)} ${nm(r.y)} (${z.w}, from the night)`); }
  /* 2. new trades: the app's own list and its own "good entry" check */
  const ideas = [], wait = []; for (const y of NPC) for (const q of L.swingRaw(y)) { if (!KINDS.includes(q.kind)) continue; const e = L.entryCheck(q); if (e && e.v !== 'Skip') ideas.push([y, q]); } ideas.sort((a, b) => (b[1].g === 2) - (a[1].g === 2));
  if (!(c.size > 0) && ideas.length) log('SIZE is 0: no new trades, only close messages');
  for (const [y, q] of c.size > 0 ? ideas : []) { const T = { open: [...S.open], done: S.done }; if (!L.slAdd(T, y, q)) continue; const r = T.open[T.open.length - 1], want = q.risk * c.size, rp = Math.min(want, Math.max(0, L.RISKCAP - S.open.reduce((a, o) => a + (o.sw || (o.y === y && o.s !== r.s) ? 0 : o.rp || 0), 0))); if (rp < want * 0.34) { log(`${nm(y)} ${q.kind}: skipped, ${L.RISKCAP}% is already at risk`); continue; }
    if (!(sizeOf(y, r.e, r.st, rp, c.account).qty > 0)) { log(`${nm(y)} ${q.kind}: skipped, the size rounds to zero`); continue; } if (quiet && q.g !== 2) { wait.push(`${SIDE(q.side)} ${nm(y)}`); continue; }
    delete r.risk; delete r.tp; Object.assign(r, { g: q.g || 0, rp: +rp.toFixed(4), sig: q.kind === 'cb' ? +q.key.match(/(\d+)$/)[1] : q.kind === 'tr' ? NP.v[y].trend.t : 0 }); const his = S.open.concat(S.hold.map(h => h[0])).filter(o => o.y === y);   /* what he may still hold in this coin, also when its close message waits for 8am */
    await c.post(newText(L, y, q, r, c.account, his), true); for (const o of his) if (o.s !== r.s && !o.sw) o.sw = now; S.open.push(r); save(); log(`posted: ${q.g === 2 ? 'A+ ' : ''}${SIDE(q.side)} ${nm(y)} (${L.SNAMES[q.kind].toLowerCase()})`); }
  /* 3. no data for 3 hours: say it once, and once more when it is back */
  const F = S.fail, was = JSON.stringify(F); for (const y of NPC) { if (bad[y]) { if (F[y]) delete F[y].back; else F[y] = { t: now }; } else if (F[y]) { if (F[y].told) F[y].back = 1; else delete F[y]; } }
  if (!quiet) { const down = NPC.filter(y => F[y] && !F[y].told && now - F[y].t >= FAIL_AFTER), back = NPC.filter(y => F[y] && F[y].back); if (down.length) { await c.post(`**The robot can't read prices** for ${down.map(nm).join(', ')} since ${when(Math.min(...down.map(y => F[y].t)))}.\nYou may miss alerts there. It keeps trying and tells you when it works again. Your stops on Lighter still work.`, true); for (const y of down) F[y].told = 1; } if (back.length) { await c.post(`Prices for ${back.map(nm).join(', ')} work again.`, false); for (const y of back) delete F[y]; } }
  if (JSON.stringify(F) !== was) save();
  /* 4. one short message each morning, without a ping */
  const s = syd(now); if (s.min >= DAILY && s.h < 12 && S.daily !== s.date) { let f = null; try { f = c.fear ? await c.fear(now) : null; } catch (e) { log('options: ' + e.message); } await c.post(dailyText(L, S, now, wait, bad, f), false); S.daily = s.date; save(); log('posted: good morning'); }
  return { L, bad, wait, changed }; }

/* ---------------- start (GitHub Actions or your own computer) ---------------- */
/* "5000", "$5,000" and "5k" are all fine. SIZE: 1, 0.5, 0,5, 50% or 50. SIZE 0 = no new trades, only close messages */
export const readAccount = s => { s = String(s == null ? '' : s).trim(); const v = parseFloat(s.replace(/[^0-9.]/g, '')) * (/\d\s*k$/i.test(s) ? 1000 : 1); return v > 0 ? v : 10000; };
export const readSize = s => { s = String(s == null ? '' : s).trim(); const v = parseFloat(s.replace(',', '.').replace(/[^0-9.]/g, '')); return !(v >= 0) ? 1 : /%/.test(s) || v > 10 ? Math.min(1, v / 100) : Math.min(1, v); };
async function main() {
  checkWebhook(); const now = Math.floor(Date.now() / 1000), account = readAccount(process.env.ACCOUNT_USD), size = readSize(process.env.SIZE), S = loadState('robot', EMPTY), post = (content, ping) => sendDiscord({ content, ping, quiet: 'ping' });   // runOnce keeps the quiet hours itself: only A+ gets through
  log(`Strata robot, ${when(now)} Sydney. Rules: ${SOURCE.name} ${SOURCE.sha}.`); const R = await runOnce(S, { now, account, size, load: liveKlines, crowdDay: liveCrowdDay, fear: liveFear, post, save: s => saveState('robot', s) });
  if (/^(1|true|yes)$/i.test(process.env.SEND_TEST || '')) { await post(`**TEST: your robot works.** This is not a trade.\nPrices: ${R.L.NPC.map(y => `${nm(y)} ${R.bad[y] ? 'NO DATA' : px(R.L.NP.v[y].px)}`).join(', ')}\nAccount ${usd(account)}, ${size === 1 ? 'full size' : size > 0 ? `size x${size}` : 'size 0: no new trades'}, open ideas ${S.open.filter(r => !r.sw).length}\n${spare.size ? `Binance didn't answer for ${R.L.NPC.filter(y => spare.has(y)).map(nm).join(', ')}, so those prices come from Hyperliquid\n` : ''}Did your phone buzz? Then you're done.`, true); log('posted: test message'); }
  log(`Done. Open ideas: ${S.open.length}.${R.wait.length ? ' Waiting for 8am: ' + R.wait.join(', ') + '.' : ''} ${R.changed ? 'Memory changed.' : 'Nothing new.'}`); }
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) start('robot', main);
