/* Early news. news.mjs reads the public first-hand sources and decides what matters; this file remembers what was seen, posts the big ones to Discord
   and writes every item with its prices to news-log.jsonl, so the idea can be tested later. It never trades. Node 20 or newer, nothing to install. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { poll, parse, classify, SOURCES } from './news.mjs';
import { sendDiscord, loadState, saveState, checkWebhook, log, start } from './shared.mjs';

const MIN = 60000, H = 60 * MIN, DAY = 24 * H, MAX = 3;      // never more than 3 messages in one run
const FILE = () => process.env.NEWS_LOG || path.join(path.dirname(fileURLToPath(import.meta.url)), 'news-log.jsonl');
/* titles come from the outside: no formatting, no mentions, no links, no line breaks */
const clean = (s, n) => { s = String(s || '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\b(https?:\/\/|www\.)\S+/gi, ' ').replace(/[*_~|`<>[\]\\]/g, ' ').replace(/@/g, '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 3).trim() + '...' : s; };
const web = u => (/^https?:\/\/[^\s<>"]{4,400}$/.test(String(u || '')) ? u : '');
export const ago = ms => { const m = Math.round(ms / MIN); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`; };

/* post only the big ones, and only while there is still something to win */
export const worthIt = (it, now) => it.big === true && !it.late && now - it.t < 3 * H;
export function newsText(it, now) {
  const mv = it.coins.filter(c => it.mv && it.mv[c]).map(c => { const p = it.mv[c].pct; return `${c === 'GOLD' ? 'gold' : c} ${Math.abs(p) < 0.05 ? 'unchanged' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p).toFixed(1)}%`}`; });
  return [`**EARLY NEWS: ${it.coins.join(', ')}**`, clean(it.title, 200), it.repo && it.body ? clean(it.body, 160) : '',
    `${clean(it.name, 40)}, ${ago(now - it.t)}`, `Price since then: ${mv.length ? mv.join(', ') : 'no data'}`, web(it.link), 'Read it first. No track record yet, so keep it small.'].filter(Boolean).join('\n'); }

export const EMPTY = { base: {}, got: {}, last: [] };        // sources that answered before, items already handled, the last titles
/* S = memory. c = { fetch, token, post(text), append(row), save(S) } */
export async function newsOnce(S, c) {
  const now = Date.now(), before = JSON.stringify(S), seenText = {}, st = { base: { ...S.base }, seen: {}, items: S.last.map(x => ({ ...x })) }; for (const k of Object.keys(S.got)) st.seen[k] = now;
  const tap = async (u, o) => { const r = await c.fetch(u, o), s = SOURCES.find(q => q.url() === u); if (!s || !r.ok) return r; const t = await r.text(); seenText[s.id] = t.slice(0, 4e6); return { ok: true, status: r.status, headers: r.headers, text: async () => t, json: async () => JSON.parse(t) }; };
  const list = await poll(st, { fetch: tap, token: c.token, all: true, log }), ids = new Set(list.map(x => x.id)), here = new Set();
  /* remember what matters and was already there when a source answered for the first time, pages without a date, and site maps (they put new dates on old pages): old things must never look like news */
  for (const s of SOURCES) if (seenText[s.id]) { let L = []; try { L = parse(s, seenText[s.id]); } catch (e) { continue; } for (const it of L) { here.add(it.id); if ((!it.t || s.kind === 'sitemap' || !S.base[s.id]) && !S.got[it.id] && !ids.has(it.id) && classify(s, it)) S.got[it.id] = now; } }
  S.base = st.base; let sent = 0; const keep = () => { for (const [k, t] of Object.entries(S.got)) if (now - t > 30 * DAY && !here.has(k)) delete S.got[k]; S.last = S.last.filter(x => now - x.at < 12 * H).slice(0, 60); c.save(S); };
  for (const it of list) { const go = worthIt(it, now) && sent < MAX; if (go) { await c.post(newsText(it, now)); sent++; }
    S.got[it.id] = now; S.last.unshift({ title: String(it.title).slice(0, 200), at: now }); keep();
    c.append({ at: new Date(now).toISOString(), t: new Date(it.t).toISOString(), src: it.src, name: it.name, title: it.title, link: it.link, coins: it.coins, why: it.why, trust: it.trust, big: !!it.big, late: !!it.late, mv: it.mv, sent: go });
    log(`${go ? 'posted' : 'only noted'}: ${it.coins.join('+')} ${clean(it.title, 90)}`); }
  if (!list.length && JSON.stringify(S) !== before) keep();
  return { list, sent, ok: st.ok, bad: st.bad }; }

async function main() {
  checkWebhook(); const S = loadState('news', EMPTY);
  const R = await newsOnce(S, { fetch, token: process.env.GITHUB_TOKEN, post: content => sendDiscord({ content, ping: true, quiet: 'ping' }), append: row => fs.appendFileSync(FILE(), JSON.stringify(row) + '\n'), save: s => saveState('news', s) });   // big news pings at any hour
  log(`Done. ${R.ok.length} of ${SOURCES.length} sources answered, ${R.list.length} new, ${R.sent} posted.`); }
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) start('news', main);
