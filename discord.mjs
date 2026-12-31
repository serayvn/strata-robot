/* What the Discord messages say and how they look. One file for both senders: the robot on GitHub and the Strata app on the PC, so a trade reads the same wherever it comes from.
   Every function gives back { type, content, embeds, pic }: content = the line you see on the locked phone, embeds = the cards, pic = what chart.mjs should draw.
   L = the app's own rules (lib.mjs on GitHub, the real functions in the app): whyPlan, SH9, ckOf, winOf, wvlOf, pfOf, tpAlt, pthOf, zoneOf, lvAhead, trigOf, trigA, tellOf, holdOf, setupEnd, SNAMES, NP, HB, QD, DBD, qdDir ...
   Words: simple first, the trader word in brackets. No emojis. */
import { drawChart, drawBoard, pxs } from './chart.mjs';
export { pxs };

/* ---------------- Sydney time (daylight saving included). t = seconds since 1970 ---------------- */
const PT = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Sydney', weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
export function syd(t) { const o = {}; for (const p of PT.formatToParts(new Date(t * 1000))) o[p.type] = p.value; const h = +o.hour % 24, m = +o.minute; return { h, m, min: h * 60 + m, date: `${o.day} ${o.month} ${o.year}`, day: `${o.weekday} ${o.day} ${o.month}`, clock: `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }; }
export const when = t => { const s = syd(t); return `${s.day}, ${s.clock}`; };
/* today only the time, else with the day */
export const at = (t, now) => { const a = syd(t), b = syd(now); return a.date === b.date ? a.clock : a.date === syd(now + 86400).date ? `tomorrow ${a.clock}` : `${a.day}, ${a.clock}`; };
/* true = trades, moved stops and closes come at night too. false = from 1 am to 8 am only A+ trades come, the rest waits until 8 am */
export const NIGHT = true;
export const QUIET = [1, 8];                         // the night: 1 am until 8 am
export const isQuiet = (t = Date.now() / 1000) => { const h = syd(t).h; return h >= QUIET[0] && h < QUIET[1]; };
/* which messages make the phone buzz by day. "Too late" has nothing to do for you, so it comes in silently */
export const PINGS = { trade: 1, ready: 1, stop: 1, close: 1, plan: 1, recap: 1, news: 1, warn: 1, test: 1, missed: 0, over: 0, note: 0 };

/* ---------------- names and numbers ---------------- */
export const GOLD = 'HL:xyz:GOLD', C = { g: 0x34d399, r: 0xfb7185, a: 0xfbbf24, b: 0x60a5fa, w: 0xe8eaee, m: 0x6b7280 };
const cn = (L, y) => (L && L.cnm ? L.cnm(y) : String(y).replace(/^HL:xyz:/, '').replace('USDT', '').replace(/^GOLD$/, 'Gold')), lt = (L, y) => (y === GOLD ? 'XAU' : cn(L, y)), W = s => (s > 0 ? 'long' : 'short'), cap = s => s.charAt(0).toUpperCase() + s.slice(1), low = s => s.charAt(0).toLowerCase() + s.slice(1);
export const WW = s => (s > 0 ? 'Long' : 'Short'), cname = y => cn(null, y);
export const link = (L, y) => 'https://app.lighter.xyz/trade/' + lt(L, y);
export const usd = v => '$' + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 9.95 ? 0 : 2 });
const pm = v => (v < 0 ? '\u2212\u2060' : '+') + usd(v), pc = (a, b) => { const d = Math.abs(a / b - 1) * 100; return `${d < 0.05 ? '0' : d.toFixed(1)}%`; }, sz = q => (q >= 1000 ? Math.round(q).toLocaleString('en-US') : String(+(+q).toPrecision(3)));
/* He picks the size himself. The only dollars in a trade message are these three steps: lose at most .25%, .5% or 1% of the account, as round numbers, and how many coins that is */
const DEC = { BTC: 5, ETH: 4, SOL: 3, ZEC: 3, Gold: 4 }, NICE = [1, 2, 2.5, 5, 10], round9 = x => { const k = 10 ** Math.floor(Math.log10(x)); return NICE.map(n => n * k).sort((a, b) => Math.abs(Math.log(a / x)) - Math.abs(Math.log(b / x)))[0]; };
/* rounded down to 3 digits, so it is quick to type and never costs more than the step */
export function coins(L, y, risk, entry, stop) { const d = Math.abs(entry - stop), k = DEC[cn(L, y)] == null ? 3 : DEC[cn(L, y)]; let q = d > 0 ? risk / d : 0; if (!(q > 0)) return 0; const g = 10 ** Math.max(-k, Math.floor(Math.log10(q)) - 2); q = +(Math.floor(q / g + 1e-6) * g).toFixed(k); return q; }
export function sizeSteps(L, y, entry, stop, acct) { const seen = new Set(), R = []; for (const p of [0.0025, 0.005, 0.01]) { const r = round9(acct * p), q = coins(L, y, r, entry, stop); if (seen.has(r) || !(q > 0) || q * entry < 10) continue; seen.add(r); R.push({ r, q }); } return R; }   // Lighter takes nothing under $10
const sizeText = (L, y, entry, stop, acct) => sizeSteps(L, y, entry, stop, acct).map(q => `To lose at most **${usd(q.r)}**: ${sz(q.q)} ${lt(L, y)}`).join('\n') || 'Your account is too small for this stop. Do not trade it.';
const off = (p, e) => `${pc(p, e)} ${p < e ? 'below' : 'above'}`, xr = (R, d = 1) => `${R < 0 ? '\u2212\u2060' : '+'}${Math.abs(R).toFixed(d)}\u00d7`;
/* the two groups of trades and the Lighter account each one belongs to. The app decides it with grpOf; until it has that function, the same split is used here */
export const GRP = { A: { n: 'Setup A', w: 'quick trade', acc: 'second account' }, B: { n: 'Setup B', w: 'longer hold', acc: 'main account' } };
export const grpOf = (L, k) => (L && L.grpOf ? L.grpOf(k) : /^(mp|qb|hc|iw|ic|id|pn|qd)$/.test(k) ? 'A' : 'B');
export const grpText = g => `${GRP[g].n}, ${GRP[g].w} (${GRP[g].acc})`;
const FAST = /^(mp|qb|hc|pn)$/, five = k => FAST.test(k);
/* how far away the stop will be, in normal days (daily ATR). Only for "get ready": the trade itself brings the app's own stop. test/texts.mjs compares them */
export const STOPS = { cb: 1.25, cg: 0.9, iw: 0.75, id: 0.75, qd: 0.5, db: 0.4 };

/* ---------------- what our tests say: everything comes out of the app's own tables ---------------- */
/* how trades of this kind usually go: [half, three quarters of the winners were not deeper in the red first, how far the middle winner got, after how many hours], in normal days (the app's PTH table) */
const pathOf = (L, y, k) => { const v = L.NP && L.NP.v[y], a = v && v.cb && v.cb.atr, p = L.pthOf ? L.pthOf(k, y === GOLD ? 'gold' : cn(L, y)) : null; return p && a > 0 ? { half: p[0] * a, most: p[1] * a, best: p[2] * a, h: p[3] } : null; };
const lasts = h => (h < 1.5 ? 'an hour' : h < 36 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`);
const f1 = x => x.toFixed(1);
/* w = wins of 100, v = a win in losses, pf = profit factor */
export function numsOf(L, y, k, n6) { const w = L.winOf(k, y, n6), v = L.wvlOf(k, y, n6); return { w, v, pf: (L.pfOf && L.pfOf(k, y, n6)) || (w && v ? (w * v) / (100 - w) : null) }; }

/* text from the outside or from another part of the app: no formatting, no mentions, no line breaks */
export const plain = (t, n = 400) => { const q = String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/[*_~|`<>[\]\\]/g, ' ').replace(/@/g, '').replace(/\s+/g, ' ').trim(); return q.length > n ? q.slice(0, n - 1).trim() + '\u2026' : q; };

/* ---------------- cards ---------------- */
const F = (name, value, inline = true) => ({ name, value, inline }), sec = (h, ...t) => `**${h}**\n${t.filter(Boolean).join('\n')}`, join = (...a) => a.filter(Boolean).join('\n\n'), cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trim() + '\u2026' : s);
/* Discord's limits: 4,096 letters in one description, 6,000 in all cards of a message together */
function fit(m) { let left = 5900; m.content = cut(m.content, 1900); for (const e of m.embeds) { e.title = e.title && cut(e.title, 250); const own = (e.title || '').length + (e.footer ? e.footer.text.length : 0) + (e.fields || []).reduce((a, f) => a + f.name.length + f.value.length, 0); if (e.description) e.description = cut(e.description, Math.max(80, Math.min(4000, left - own))); left -= own + (e.description || '').length; } return m; }
const TF = k => (five(k) ? 300 : /^(cb|sb|tr|wb|mu|td)$/.test(k) ? 14400 : 3600);
export const tfOf = TF, NBARS = { 300: 66, 3600: 66, 14400: 66 };

/* lines on the picture: the level this trade is about, and the first old high or low ahead (first place where price can get stuck) */
function weekEdge(L, y, side, t) { const m = L.HB && L.HB[y]; if (!m) return 0; let v = 0; for (const b of m.values()) if (b.t < t - 6 * 3600 && b.t >= t - 174 * 3600) v = !v ? (side > 0 ? b.h : b.l) : side > 0 ? Math.max(v, b.h) : Math.min(v, b.l); return v; }
function levelsOf(L, y, q, t) { const R = [], v = (L.NP && L.NP.v[y]) || {}, up = q.side > 0; if (/^i[wc]$/.test(q.kind)) { const p = weekEdge(L, y, q.side, t); if (p) R.push({ p, n: up ? 'This week\u2019s high' : 'This week\u2019s low' }); } if (q.kind === 'qd' && L.QD && L.QD.v) R.push({ p: up ? L.QD.v.r.hi : L.QD.v.r.lo, n: up ? 'Quiet day high' : 'Quiet day low' }); if (q.kind === 'wb' && v.wb) R.push({ p: v.wb.lvl, n: up ? 'Last week\u2019s high' : 'Last week\u2019s low' }); const a = L.lvAhead ? L.lvAhead(y, q.side, q.entry, 0.004) : null; if (a && !R.some(z => Math.abs(z.p / a.p - 1) < 0.002)) R.push({ p: a.p, n: cap(a.n) }); return R; }
const picOf = (L, y, k, o) => Object.assign({ name: cn(L, y), y, tf: TF(k) }, o);

/* ---------------- how a message is built (new on 28 Dec 2026) ----------------
   One trade, one message, with its own sender name ("ETH long"), so trades that come at the same moment never run together. One table to copy from, one picture, almost no sentences.
   Old cards shrink by themselves (overCard): the channel shows only what still counts. Long explanations live in the app. */
const G9 = g => GRP[g].acc, BAD = { wait: { t: 'WAIT', c: '#fbbf24' }, long: { t: 'LONG NOW', c: '#34d399' }, short: { t: 'SHORT NOW', c: '#fb7185' }, stop: { t: 'MOVE THE STOP', c: '#60a5fa' }, shut: { t: 'CLOSE IT NOW', c: '#fbbf24' } };
/* a small table in a code block: the columns stay straight on a phone too, and a number is easy to copy */
const tbl = (R, lang = '') => { R = R.filter(Boolean).map(r => r.map(c => String(c == null ? '' : c).replace(/\u2212\u2060?/g, '-').replace(/\u00d7/g, 'x'))); const w = []; for (const r of R) r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, c.length); }); return '```' + lang + '\n' + R.map(r => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i] + 2))).join('').trimEnd()).join('\n') + '\n```'; };
const pct = (p, e) => `${p < e ? '-' : '+'}${(Math.abs(p / e - 1) * 100).toFixed(1)}%`, live = t => `<t:${Math.round(t)}:t> (<t:${Math.round(t)}:R>)`, who = (L, r) => `${cn(L, r.y)} ${W(r.s != null ? r.s : r.side)}`;
/* why, in one or two very short sentences. WHY = the trade has started, SOON = it is only close */
export const WHY = { cg: () => 'Big drop, and most small traders already left. Price often bounces then.', cb: () => 'Calm for 2 weeks, then a sharp move. Such a move often goes on.', sb: () => 'Quiet for weeks, then a big move. Such a move often goes on.', db: u => `It broke the ${u ? 'high' : 'low'} of the day, and the bigger trend agrees.`, bp: () => 'Many big coins jump together with heavy buying. That often goes on.', hv: () => 'It rises fast, and a lot of real money buys it.', tr: u => `The big trend turned ${u ? 'up' : 'down'}, out of a calm market.`, wb: u => `The day closed ${u ? 'above last week\u2019s high' : 'below last week\u2019s low'}. That can start a big move.`, iw: u => `Calm market, and it broke ${u ? 'above' : 'below'} this week\u2019s range.`, id: () => 'Everybody had to sell at once. Price often bounces then.', qd: u => `Gold had a quiet day and now breaks ${u ? 'up' : 'down'} with the trend.`, mp: () => 'People are forced to sell many coins at once. Price often bounces fast.', qb: u => `A calm market breaks ${u ? 'up' : 'down'}, and the other big coins do too.`, hc: () => 'Sharp crash in a wild market. Price often bounces fast.', dx: () => 'Small traders sell, so futures are cheap. That often turns around.', mu: () => 'Weekend buyers borrowed too much. They often sell on Monday.', td: () => 'Small traders keep buying while it falls. Many of them have to sell later.', ic: () => 'Very calm, right at the edge of this week\u2019s range.' };
const SOON = { cg: () => 'Big drop, and most small traders already left. It just has to be big enough.', cb: () => 'It was calm for 2 weeks and starts to move.', tr: u => `The big trend is about to turn ${u ? 'up' : 'down'}.`, iw: u => `Calm market, close to the ${u ? 'top' : 'bottom'} of this week\u2019s range.`, id: () => 'It drops hard, and many people have to sell.', qd: u => `Gold had a quiet day and is close to its ${u ? 'high' : 'low'}.`, db: u => `It is close to the ${u ? 'high' : 'low'} of the day, and the bigger trend agrees.` };
const whyOf = (k, s, T = WHY) => { const f = T[k] || WHY[k]; return f ? `**Why** ${f(s > 0)}` : ''; };
/* when the candle this setup looks at closes next */
export const barOf = k => (k === 'tr' ? 14400 : k === 'qd' ? 300 : k === 'db' ? 900 : 3600);
export const nextClose = (k, now) => (Math.floor(now / barOf(k)) + 1) * barOf(k);

/* ---------------- 1. a new trade ----------------
   q = the app's idea { kind, side, entry, stop, tp, sp, exp, n6, g }. o = { now, acct (dollars, for the three sizes), t (signal), mine: [open trades in this coin, both groups], many: open trades in all coins, note } */
export function tradeMsg(L, y, q, o) {
  const n = cn(L, y), s = q.side, up = s > 0, g = grpOf(L, q.kind), z = L.zoneOf(q), K = L.ckOf(y, q.kind, s), N = numsOf(L, y, q.kind, q.n6), end = L.setupEnd(q.kind, y), tE = end ? o.now + end : 0, tU = q.exp > 0 ? q.exp : 0, aplus = q.g === 2, till = tU ? syd(tU).clock : '', name = L.SNAMES[q.kind] || q.name || '';
  const same = (o.mine || []).filter(r => grpOf(L, r.kind) === g), opp = same.find(r => r.s !== s), more = same.find(r => r.s === s);
  const warn = [opp ? `**First close your ${W(opp.s)} on ${n}.**` : more && /^(sb|db|bp)$/.test(q.kind) ? `**Already ${W(s)} ${n}? Skip this one.**` : more ? `**Already ${W(s)} ${n}?** This adds to it, with its own stop.` : '', o.many >= 4 ? `**${o.many} trades open.** Keep the risk of all together under 3%.` : '', o.note || ''].filter(Boolean).join('\n');
  const steps = sizeSteps(L, y, q.entry, q.stop, o.acct);
  const e1 = { color: up ? C.g : C.r, title: `${WW(s)} ${n} now${aplus ? ' \u00b7 A+' : ''}`, url: link(L, y), description: [`**${name}** \u00b7 ${G9(g)}`, whyOf(q.kind, s), tbl([[up ? 'Buy' : 'Sell', pxs(q.entry)], ['Stop', pxs(q.stop), pct(q.stop, q.entry)], q.tp ? ['Target', pxs(q.tp), pct(q.tp, q.entry)] : ['Target', 'none']]), '**Pick one size**' + (steps.length ? tbl(steps.map(x => [`${sz(x.q)} ${lt(L, y)}`, `risks ${usd(x.r)}`])) : '\nToo small for this stop. Skip it.'),
    tU ? `**Get in before** ${live(tU)}` : '', z ? `**Too late ${up ? 'above' : 'below'}** ${pxs(z.far)}` : '', end ? `**Close by** <t:${Math.round(tE)}:f>` : '**Close it** when I message you', warn].filter(Boolean).join('\n'), footer: K ? { text: `${K.n} of ${K.of} checks passed` } : undefined };
  return fit({ type: 'trade', aplus, group: g, who: `${n} ${W(s)}`, content: `**${WW(s)} ${n} now** \u00b7 ${pxs(q.entry)} \u00b7 stop ${pxs(q.stop)}`, embeds: [e1], pic: picOf(L, y, q.kind, { badge: up ? BAD.long : BAD.short, sub: `${name}, ${L.holdOf(q.kind, y)}`, tiles: [{ n: 'Can lose', v: pct(q.stop, q.entry).slice(1), c: '#fb7185' }, { n: 'Can win', v: q.tp ? pct(q.tp, q.entry).slice(1) : 'open', c: '#34d399' }, N.w ? { n: 'Wins about', v: `${N.w} of 100` } : null, till ? { n: 'Get in before', v: till } : null].filter(Boolean), side: s, entry: q.entry, stop: q.stop, target: q.tp || 0, far: z ? z.far : 0, sig: { t: (o.t || o.now) - 1 }, levels: levelsOf(L, y, q, o.t || o.now) }) }); }

/* ---------------- 2. wait: a trade is close, but it has not started ----------------
   r = { y, k (setup), s, p (price it needs), px (now), done 0-1, st (stop distance), six, btc }. o = { now, acct }. No size and no stop here on purpose: this is not a trade yet. The numbers come with the trade itself */
export function readyMsg(L, r, o) {
  const n = cn(L, r.y), g = grpOf(L, r.k), up = r.s > 0, name = L.SNAMES[r.k], crash = /^(cg|id)$/.test(r.k), tC = nextClose(r.k, o.now), clock = syd(tC).clock, side = crash ? 'under' : up ? 'above' : 'below';
  const e = { color: C.a, title: `Wait: ${n} ${W(r.s)}`, url: link(L, r.y), description: [`**No trade yet. Don\u2019t ${up ? 'buy' : 'sell'}.**`, whyOf(r.k, r.s, SOON), `**Next check** <t:${tC}:R>`, `**If it starts** you get \u201c${WW(r.s)} ${n} now\u201d`].join('\n'), footer: { text: `${name} \u00b7 ${GRP[g].acc}` } };
  return fit({ type: 'ready', group: g, who: `${n} ${W(r.s)}`, content: `**Wait, no trade yet** \u00b7 ${n} ${W(r.s)} could start at ${clock}`, embeds: [e], pic: picOf(L, r.y, r.k, { badge: BAD.wait, sub: `${WW(r.s)} could start at ${clock}`, tiles: [{ n: 'Now', v: pxs(r.px) }, { n: 'Has to be', v: `${side} ${pxs(r.p)}`, c: '#fbbf24' }, { n: 'Next check', v: clock }], side: r.s, trig: [{ p: r.p, s: r.s, n: cap(side), c: '#fbbf24' }], now: Math.abs(r.px / r.p - 1) > 0.0004 ? r.px : 0 }) }); }

/* the finished trade as a picture: in, out, stop, target and the result */
const endPic = (L, r, z, badge, res, good) => picOf(L, r.y, r.kind, { badge, sub: `${WW(r.s)}, ${low(L.SNAMES[r.kind])}`, tiles: [{ n: 'In', v: pxs(r.e) }, { n: z.now ? 'Now' : 'Out', v: pxs(z.x) }, { n: 'Price', v: pct(z.x, r.e) }, { n: 'Result', v: String(res).replace(/\u2212\u2060?/g, '-').replace(' the risk', ' risk'), c: good ? '#34d399' : '#fb7185' }], side: r.s, entry: r.e, stop: r.st, target: r.tp || 0, sig: { t: r.t, n: 'In' }, exit: { t: z.t, p: z.x } });

/* ---------------- an old card, made small. w: started / away (get ready), ran / failed / time (too late), done (the trade is over, o = { x, t }: this one keeps its chart) ---------------- */
export function overCard(L, r, w, o = {}) { const n = cn(L, r.y), k = r.kind || r.k, d = r.e > 0 ? Math.abs(r.e - (r.s0 || r.st)) : 0, R = w === 'done' && d > 0 ? r.s * (o.x - r.e) / d : 0, S = `${n} ${W(r.s)}`, keep = r.st > 0 ? `Already in? Keep your stop at **${pxs(r.st)}**.` : '';
  const X = { started: [`Started: ${S}`, ''], away: [`No trade: ${S}`, 'It did not start.'], ran: [`Too late: ${S}`, `Price went too far. ${keep}`], failed: [`Too late: ${S}`, `Price turned around. ${keep}`], time: [`Too late: ${S}`, `The time is over. ${keep}`], done: [`${R >= 0 ? 'Won' : 'Lost'}: ${S} ${xr(R)}`, `${pxs(r.e || 0)} to ${pxs(o.x || 0)}`] }[w];
  return fit({ type: 'over', group: grpOf(L, k), who: S, content: '', embeds: [{ color: w === 'done' ? (R >= 0 ? C.g : C.r) : C.m, title: X[0], description: w === 'done' ? `**${L.SNAMES[k]}** \u00b7 ${X[1]}` : X[1] || L.SNAMES[k] }], pic: w === 'done' && r.t > 0 ? endPic(L, r, { x: o.x, t: o.t || r.t }, { t: R >= 0 ? 'WON' : 'LOST', c: R >= 0 ? '#34d399' : '#fb7185' }, xr(R) + ' the risk', R >= 0) : null }); }

/* what is about to happen in one market? Every trade that is at least 75% there: [{ y, k, s, p, px, done, st, six, btc }]. o = { now, px } */
export function nearOf(L, y, o) { const v = L.NP.v[y], R = [], px = o.px || (v && v.px); if (!v || !v.cb || !(px > 0)) return R; const Cb = v.cb, at1 = Cb.atr, T = L.trigOf(y), A = L.trigA ? L.trigA(y) : null, d = L.DXS && L.DXS[y] && L.DXS[y].v, k6 = (k, s) => { const x = L.sixOf(y, k, s, Cb.T, k === 'tr' ? v.trend.r4 : Cb.rk, k === 'tr' ? v.trend.cn : (Cb.all || []).length >= 5 && Cb.all.slice(-5).reduce((a, q) => a + q.R, 0) < 0), z = L.sixRows(x).filter(q => !q.ok).map(q => q.n); return { n: x.n, of: 6, no: z }; };
  if (T && T.calm) for (const s of [1, -1]) { const t = s > 0 ? T.up : T.dn; if (!t || !t.ok) continue; if (t.k === 'cb') { const done = s * Math.log(px / Cb.r6) / (2 * Cb.s6); if (done >= 0.75) R.push({ y, k: 'cb', s, p: t.p, px, done, st: STOPS.cb * at1 * t.p, six: k6('cb', s) }); } else { const left = 14400 - (o.now % 14400), gap = s * (t.p / px - 1) / at1; if (gap <= 0.15 && left <= 7200) R.push({ y, k: 'tr', s, p: t.p, px, done: 0.9, st: 0, six: k6('tr', s) }); } }
  if (A && A.calm && A.up && !R.length) for (const s of [1, -1]) { const t = s > 0 ? A.up : A.dn, b6 = v.intra.now.b6, done = Math.log(px / b6) / Math.log(t.p / b6); if (t.ok && s * (t.p - b6) > 0 && done >= 0.75) R.push({ y, k: 'iw', s, p: t.p, px, done, st: STOPS.iw * at1 * t.p }); }
  const B = L.NP.v.BTCUSDT; if (A && A.dip && B && B.intra) { const z = q => Math.log(q.px / q.intra.now.b6) / q.intra.now.s6, N = v.intra.now, done = Math.min(-z(Object.assign({}, v, { px })) / 2, -z(B)); if (B.intra.now.rk > 0.5 && done >= 0.75) { const p = N.b6 * Math.exp(-2 * N.s6); R.push({ y, k: 'id', s: 1, p, px, done, st: STOPS.id * at1 * p }); } }
  /* crowd gone: wild, a big fall of the coin and of BTC, and Bitcoin's small traders not piled into longs */
  const q = d && d.cgn; if (q && !q.fire && !(T && T.busy) && q.rk > 0.5 && q.brk > 0.5 && q.zl != null && q.zl < 0.5) { const self = y === 'BTCUSDT', z = Math.log(px / q.ref) / q.d, done = Math.min(-z, self ? 9 : -q.bz / 0.5); if (done >= 0.75) { const K = L.cgRows ? L.cgRows(Object.assign({}, q, { z }), y) : [], no = K.filter(x => !x.ok).map(x => x.n); R.push({ y, k: 'cg', s: 1, p: q.ref * Math.exp(-q.d), px, done, st: STOPS.cg * at1 * px, btc: self, six: K.length ? { n: K.length - no.length, of: K.length, no } : null }); } }
  /* gold after a quiet day: a quarter of a normal day away from yesterday's high or low */
  const Qd = y === GOLD && L.qdDir ? L.qdDir() : 0, Qr = Qd && L.QD.v.r; if (Qd && Qr.from <= o.now) { const p = Qd > 0 ? Qr.hi : Qr.lo, gap = Qd * (p / px - 1) / Qr.atr; if (gap <= 0.25) R.push({ y, k: 'qd', s: Qd, p, px, done: 0.8, st: STOPS.qd * Qr.atr * p }); }
  /* the high or low of the day, once every question about the background says yes */
  const Dr = L.DBD && L.DBD.v[y] && L.DBD.v[y].r; if (Dr && !Dr.sig && o.now - Dr.T < 1800) for (const s of [1, -1]) { const p = s > 0 ? Dr.hi : Dr.lo; if (!(p > 0) || (s > 0 ? Dr.nu : Dr.nd) < Dr.n) continue; const gap = s * (p / px - 1) / Dr.atr; if (gap >= 0 && gap <= 0.15) R.push({ y, k: 'db', s, p, px, done: 0.76, st: STOPS.db * Dr.atr * p }); }
  return R; }

/* ---------------- 3. too late. Only sent when the old card can't be changed. r = the trade as it was sent, w = ran / failed / time ---------------- */
export function missedMsg(L, r, w, o) { const m = overCard(L, r, w, o); return Object.assign(m, { type: 'missed', content: `**Too late** \u00b7 ${who(L, r)}` }); }

/* ---------------- 4. move the stop. to = new stop ---------------- */
export function stopMsg(L, r, to, o) { const g = grpOf(L, r.kind), up = r.s > 0, safe = r.s * (to - r.e) >= 0, u0 = Math.abs(r.e - (r.s0 || r.st)), R = r.s * (to - r.e) / u0, nm = L.SNAMES[r.kind];
  return fit({ type: 'stop', group: g, who: who(L, r), content: `**Move the stop** \u00b7 ${who(L, r)} \u00b7 ${pxs(to)}`, embeds: [{ color: C.b, title: `Move the stop: ${who(L, r)}`, url: link(L, r.y), description: [`**${nm}** \u00b7 ${G9(g)}`, tbl([['Old stop', pxs(r.st)], ['New stop', pxs(to)]]), `**Why** Price moved your way, so the stop follows it.`, `**${safe ? 'Now safe' : 'Can still lose'}** ${xr(R)} the risk`, r.kind === 'qd' ? `Price already ${up ? 'below' : 'above'} it? Close the trade.` : ''].filter(Boolean).join('\n') }],
    pic: picOf(L, r.y, r.kind, { badge: BAD.stop, sub: `${WW(r.s)}, ${low(nm)}`, tiles: [{ n: 'Old stop', v: pxs(r.st) }, { n: 'New stop', v: pxs(to), c: '#60a5fa' }, { n: safe ? 'Now safe' : 'Can still lose', v: `${xr(R)} the risk`, c: safe ? '#34d399' : '#fb7185' }], side: r.s, entry: r.e, inn: 'In', stop: to, stopN: 'New stop', stop0: r.st, target: r.tp || 0, sig: { t: r.t, n: 'In' }, now: 0 }) }); }

/* ---------------- 5. it's over: target, stop, time, trend, back in the range ----------------
   r = the trade, z = { x: price, t, w }, o = { now, usd: result in dollars and qty: only when he tracked this trade himself, rest: other trades of the same group and side still open } */
export function closeMsg(L, r, z, o) { const g = grpOf(L, r.kind), up = r.s > 0, hit = z.w === 'stop' || z.w === 'target', d = Math.abs(r.e - (r.s0 || r.st)), R = d > 0 ? r.s * (z.x - r.e) / d : 0, good = R >= 0, sum = o.usd != null ? pm(o.usd) : `${xr(R)} the risk`, rest = o.rest || [], nm = L.SNAMES[r.kind], moved = z.w === 'stop' && r.s0 && r.s0 !== r.st, shut = z.w === 'time' && r.kind === 'qd' && L.setupEnd(r.kind, r.y, r.t) < 86400;
  const head = z.w === 'target' ? 'Target hit' : moved && good ? 'Stopped with a profit' : z.w === 'stop' ? 'Stop hit' : 'Close it now', why = { target: 'Price got as far as such a move usually goes.', stop: moved && good ? 'Price turned around after you moved the stop.' : 'Price went the wrong way.', time: shut ? 'The gold market closes soon, and price can jump.' : 'Its time is over. After that it made nothing more in our tests.', 'trend over': 'The big trend is over.', 'back inside': 'Price is back inside the old range.', 'came back': 'Price came back half a normal day from its best.' }[z.w] || cap(String(z.w));
  const act = r.sw ? 'Still have it? Close it now.' : hit ? `Check on Lighter that it\u2019s closed. Cancel the ${z.w === 'stop' ? (r.tp ? 'target' : 'rest') : 'stop'}.` : `**1.** ${up ? 'Sell' : 'Buy back'} ${o.qty > 0 ? `**${sz(o.qty)} ${lt(L, r.y)}**` : rest.length ? '**this part**' : '**all of it**'} at market\n**2.** Cancel its stop${rest.length ? `\nKeep: ${rest.map(k => low(L.SNAMES[k.kind])).join(', ')}` : ''}`;
  return fit({ type: 'close', group: g, good, who: who(L, r), content: `**${head}** \u00b7 ${who(L, r)} \u00b7 ${sum}`, embeds: [{ color: hit ? (good ? C.g : C.r) : C.a, title: `${head}: ${who(L, r)}`, url: link(L, r.y), description: [`**${nm}** \u00b7 ${G9(g)}`, `**Why** ${why}`, act, o.late ? `It ended <t:${Math.round(z.t)}:f>.` : ''].filter(Boolean).join('\n') }],
    pic: endPic(L, r, { x: z.x, t: z.t || o.now, now: !hit }, hit ? { t: head.toUpperCase(), c: good ? '#34d399' : '#fb7185' } : BAD.shut, sum, good) }); }

/* ---------------- 6. the plan at 9 in the morning ---------------- */
const DIRW = v => (v && v.trend ? (v.trend.vote >= 2 ? 'going up' : v.trend.vote <= -2 ? 'going down' : 'sideways') : '');
/* Setup B in one market: what it waits for, both ways. { t: text, lines: for the picture } */
/* one line per thing that can start: "Long above **48,032**, if the day closes there, at 11 am, 1.5% away" */
const startLine = r => { const t = r.p ? r.t.replace(pxs(r.p), `**${pxs(r.p)}**`) : `**${r.t}**`; return `${t}: ${r.b.replace(/ \u00b7 /g, ', ')}.`; }, startLines = S => S.filter(r => r.p).slice(0, 3).map(r => ({ p: r.p, n: /^(cg|ic)$/.test(r.k) ? `${WW(r.s)} near` : r.s > 0 ? 'Long above' : 'Short below', s: r.s }));
export function waitB(L, y) { const n = cn(L, y), T = L.trigOf(y); if (!T) return { t: 'No prices right now.', lines: [] }; const S = (L.startsOf && L.startsOf(y, 'B')) || [];
  if (S.length) return { t: S.slice(0, 4).map(startLine).join('\n'), lines: startLines(S) };
  if (T.busy) return { t: T.calm ? 'It broke out in the last days. Do nothing, wait for the next one.' : 'It already came back from its last drop. Do nothing, wait for the next one.', lines: [] };
  if (T.calm) return { t: `Do nothing. A breakout would be too weak now (${Math.max(T.up ? T.up.n6 : 0, T.dn ? T.dn.n6 : 0)} of 6 checks, it needs 4).`, lines: [] };
  return { t: y === GOLD ? 'Do nothing. Gold is wild, and all of its longer setups need a calm market.' : `Do nothing. ${n} is wild and no setup is close.`, lines: [] }; }
/* Setup A in one market: a break of this week's range, a quiet day in gold, a sudden sell-off (the app's startsOf) */
export function waitA(L, y) { const T = L.trigA ? L.trigA(y) : null, S = (L.startsOf && L.startsOf(y, 'A')) || []; if (S.length) return { t: S.map(startLine).join('\n'), lines: startLines(S) }; if (!T) return { t: '', lines: [] };
  return { t: y === GOLD && !T.calm ? 'Do nothing. Gold is wild, and its quick setups need a calm market or a quiet day.' : T.calm && !T.bc ? 'Do nothing. It is calm, but BTC is wild and moves it too.' : 'Do nothing. A break of this week\u2019s range would be too weak now.', lines: [] }; }
/* open trades as a table: how each one stands and where its stop is */
const openTbl = (L, R) => tbl(R.map(r => { const v = L.NP.v[r.y], p = v && v.px > 0 ? r.s * (v.px / r.e - 1) * 100 : null; return [who(L, r), p == null ? '' : `${p < 0 ? '-' : '+'}${Math.abs(p).toFixed(1)}%`, `stop ${pxs(r.st)}`]; }));
export function planMsg(L, o) {
  const Y = L.NPC, open = o.open || [], bad = o.bad || {}, day = syd(o.now).day, N = []; for (const y of Y) { if (bad[y]) continue; const v = L.NP.v[y] || {}, px = v.px || 0; for (const g of ['B', 'A']) for (const r of (L.startsOf && L.startsOf(y, g)) || []) if (r.p > 0 && px > 0 && r.s) N.push({ y, r, d: Math.abs(r.p / px - 1) }); }
  N.sort((a, b) => a.d - b.d); const near = N.slice(0, 5).map(q => [cn(L, q.y), W(q.r.s), `${/^(cg|id)$/.test(q.r.k) ? 'under' : q.r.s > 0 ? 'above' : 'below'} ${pxs(q.r.p)}`, `${(q.d * 100).toFixed(1)}%`]), dead = Y.filter(y => bad[y]).map(y => cn(L, y));
  return fit({ type: 'plan', content: `**Plan for ${day}** \u00b7 nothing to do now`, embeds: [{ color: C.w, title: `Plan for ${day}`, description: [near.length ? '**Closest to a trade**' + tbl(near) : '**Nothing is close today.**', open.length ? '**You may still hold**' + openTbl(L, open) : '', (o.wait || []).length ? `**Still good from the night**\n${o.wait.map(t => '- ' + t).join('\n')}` : '', (o.lost || []).length ? `**Missed in the night**\n${o.lost.map(t => '- ' + t).join('\n')}` : '', dead.length ? `**No prices** for ${dead.join(', ')}` : ''].filter(Boolean).join('\n'), footer: { text: 'You get a message when one starts.' } }],
    board: Y.map(y => { const v = L.NP.v[y] || {}, k = v.cb && v.cb.rk != null ? (v.cb.rk <= 0.5 ? 'Calm' : 'Wild') : '', t = DIRW(v); return { y, name: cn(L, y), sub: [k, t].filter(Boolean).join('\n'), lines: bad[y] ? [] : waitB(L, y).lines }; }) }); }

/* ---------------- 7. the recap at 9 in the evening ----------------
   o = { now, done: ended today, open, fresh, from, usd(r): dollars of a trade he tracked himself or null, month: { n, w, R, pf } }. Everything else counts in risks: 1x = what the stop would have cost, whatever size he picked */
export const riskR = r => { const d = Math.abs(r.e - (r.s0 || r.st)); return d > 0 ? r.s * (r.x - r.e) / d : 0; };
export function recapMsg(L, o) { const day = syd(o.now).day, D = o.done || [], sum = D.reduce((a, r) => a + riskR(r), 0), w = D.filter(r => riskR(r) >= 0).length, money = r => (o.usd ? o.usd(r) : null), mine = D.map(money).filter(x => x != null), WH = { stop: 'stop', target: 'target', time: 'time up', 'came back': 'came back', 'trend over': 'trend over', 'back inside': 'back inside' }, M = o.month, X = R => xr(R).replace(/\u2212\u2060?/g, '-').replace('\u00d7', 'x');
  /* the diff colours a line green or red by its first letter */
  const done = D.length ? tbl(D.map(r => [X(riskR(r)), who(L, r), WH[r.w] || r.w]), 'diff') : '';
  return fit({ type: 'recap', content: `**Recap** \u00b7 ${D.length ? `${w} of ${D.length} won \u00b7 ${xr(sum)} the risk` : 'no trade ended today'}`, embeds: [{ color: !D.length ? C.w : sum >= 0 ? C.g : C.r, title: `${day}${D.length ? `: ${xr(sum)} the risk` : ''}`, description: [D.length ? '**Ended today**' + done : '**No trade ended today.**', mine.length ? `**Your own** ${pm(mine.reduce((a, x) => a + x, 0))}` : '', (o.open || []).length ? '**Still open**' + openTbl(L, o.open) : '', M && M.n >= 3 ? '**Last 30 days**' + tbl([['Won', `${M.w} of ${M.n}`], ['Together', `${X(M.R)} the risk`], M.pf ? ['Profit factor', f1(M.pf)] : null]) : ''].filter(Boolean).join('\n'), footer: { text: `1x the risk = what the stop costs you${o.from ? ` \u00b7 ${o.from}` : ''}` } }], pic: null }); }

/* ---------------- 8. news, test, warnings ---------------- */
/* it = { coins, title, body, name, ago, moved, link }: all of it already cleaned by the sender, because it comes from the outside */
export function newsMsg(it) { return fit({ type: 'news', content: `**Early news:** ${it.coins.join(', ')}`, embeds: [{ color: C.b, title: it.title, url: it.link || undefined, description: [it.body, `**Price since then:** ${it.moved}`, 'Read it first. It tells you why price may start to move. Do not trade because of it alone: most news trades lost in our tests.'].filter(Boolean).join('\n\n'), footer: { text: `${it.name}, ${it.ago}` } }], pic: null }); }
export const noteMsg = (title, text, o = {}) => fit({ type: o.type || 'note', content: `**${title}**`, embeds: [{ color: o.color == null ? C.m : o.color, title: o.head || undefined, description: text }], pic: o.pic || null, board: o.board });

/* ---------------- the picture. bars(y, tf, n) gives candles; when something fails the message goes out without a picture ---------------- */
export async function picture(m, bars) { try { if (m.board) { const R = await Promise.all(m.board.map(async q => { let b = []; try { b = await bars(q.y, 14400, 60); } catch (e) { /* no prices for this one */ } return Object.assign({}, q, { bars: b }); })); return R.some(q => q.bars.length > 5) ? await drawBoard(R) : null; } if (!m.pic) return null; const p = m.pic, B = await bars(p.y, p.tf, NBARS[p.tf] || 66); return B && B.length > 5 ? await drawChart(Object.assign({ bars: B }, p)) : null; } catch (e) { return null; } }
/* what goes to Discord: { content, embeds } with the picture linked into the first card */
export function payload(m, png) { const E = m.embeds.map(e => Object.assign({}, e)); if (png) E[0].image = { url: 'attachment://chart.png' }; for (const e of E) for (const k of Object.keys(e)) if (e[k] === undefined || e[k] === '') delete e[k]; return { name: m.who || 'Strata', content: m.content, embeds: E, files: png ? [{ name: 'chart.png', type: 'image/png', data: png }] : [] }; }
