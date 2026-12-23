/* Shared by robot.mjs and news-run.mjs: Sydney time, the memory file (state.json) and the Discord sender. No dependencies, Node 20+.

   import { sendDiscord, loadState, saveState, isQuiet, log } from './shared.mjs';
   const s = loadState('news', { seen: [] });                        // your own part of state.json, nobody else touches it
   await sendDiscord({ content: 'Text', ping: true });               // 1am-8am Sydney: arrives without a ping (default)
   await sendDiscord({ content: 'Text', ping: true, quiet: 'hold' }) // 1am-8am: not sent, returns { held: true }, try again later
   await sendDiscord({ content: 'Text', ping: true, quiet: 'ping' }) // pings at any hour (only for things worth waking up for)
   saveState('news', s);                                             // save after every message, so nothing is sent twice
   The workflow saves state.json to the repo after all steps, also when one of them failed.
   A public repo shows state.json and the logs to everyone: keep account size and dollar amounts out of both. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const sleep = ms => new Promise(r => setTimeout(r, ms)), DIR = path.dirname(fileURLToPath(import.meta.url));

/* ---------------- Sydney time (daylight saving included). t = seconds since 1970 ---------------- */
const PT = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Sydney', weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
export function syd(t) { const o = {}; for (const p of PT.formatToParts(new Date(t * 1000))) o[p.type] = p.value; const h = +o.hour % 24, m = +o.minute; return { h, m, min: h * 60 + m, date: `${o.day} ${o.month} ${o.year}`, day: `${o.weekday} ${o.day} ${o.month}`, clock: `${h % 12 || 12}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}` }; }
export const when = t => { const s = syd(t); return `${s.day}, ${s.clock}`; };
export const QUIET = [1, 8];                         // from 1am until 8am nothing pings, except what asks for it
export const isQuiet = (t = Date.now() / 1000) => { const h = syd(t).h; return h >= QUIET[0] && h < QUIET[1]; };

/* ---------------- log: never shows the webhook (logs of a public repo can be read by anyone) ---------------- */
const hook = () => String(process.env.DISCORD_WEBHOOK || '').trim();
export const hide = s => { const u = hook(); s = String(s); if (u) s = s.split(u).join('[webhook]'); return s.replace(/webhooks\/[^\s"'<>]+/g, 'webhooks/[hidden]'); };
export const log = (...a) => console.log(hide(a.map(x => (typeof x === 'string' ? x : x instanceof Error ? x.message : JSON.stringify(x))).join(' ')));

/* ---------------- memory: one file, one part per script ---------------- */
const FILE = () => process.env.STATE_FILE || path.join(DIR, 'state.json');
function readAll() { let t; try { t = fs.readFileSync(FILE(), 'utf8'); } catch (e) { return {}; } try { const o = JSON.parse(t); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch (e) { /* below */ } throw new Error('state.json is damaged. Delete it in the repo to start with an empty memory (open trades are then forgotten).'); }
export function loadState(name, base = {}) { return Object.assign(structuredClone(base), readAll()[name]); }
export function saveState(name, value) { const all = readAll(); all[name] = value; const t = JSON.stringify(all, null, 1).replace(/\[\s+([-\d.,\se]+?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, '') + ']') + '\n', f = FILE(); fs.writeFileSync(f + '.tmp', t); fs.renameSync(f + '.tmp', f); }

/* ---------------- Discord ---------------- */
export function checkWebhook() { const u = hook(); if (!u) throw new Error('The secret DISCORD_WEBHOOK is missing. See step 4 in the README.'); if (!/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+$/.test(u) && !/^http:\/\/127\.0\.0\.1:\d+\//.test(u)) throw new Error('The secret DISCORD_WEBHOOK is not a Discord webhook link. It should start with https://discord.com/api/webhooks/'); return u; }
/* payload: { content, embeds, ping, quiet, name }. Returns { sent, held, silent, id }. Throws when Discord refuses, without ever showing the link. */
export async function sendDiscord(payload) {
  const p = typeof payload === 'string' ? { content: payload } : payload || {}, q = isQuiet(p.now), url = checkWebhook(); if (q && p.quiet === 'hold') return { sent: false, held: true };
  const ping = !!p.ping && (!q || p.quiet === 'ping'), text = String(p.content || ''), tail = ping ? '\n@everyone' : '', body = { username: p.name || 'Strata robot', content: (text.length + tail.length > 2000 ? text.slice(0, 1985) + '...' : text) + tail, allowed_mentions: { parse: ping ? ['everyone'] : [] }, flags: (p.embeds ? 0 : 4) | (ping ? 0 : 4096) };   // 4 = no link preview, 4096 = arrives silently
  if (p.embeds) body.embeds = p.embeds; let why = 'Discord did not take the message';
  for (let k = 0; k < 5; k++) { let r; try { r = await fetch(url + '?wait=true', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) }); } catch (e) { why = 'Discord did not answer'; await sleep(1500 * (k + 1)); continue; }
    if (r.ok) { const j = await r.json().catch(() => ({})); await sleep(400); return { sent: true, held: false, silent: !ping, id: j.id }; }
    if (r.status === 429) { const j = await r.json().catch(() => ({})); why = 'Discord asked to slow down'; await sleep(Math.min(15, +j.retry_after || 2) * 1000 + 200); continue; } if (r.status >= 500) { why = 'Discord answered ' + r.status; await sleep(1500 * (k + 1)); continue; }
    throw new Error([401, 403, 404].includes(r.status) ? `Discord doesn't know this webhook link any more (${r.status}). Make a new webhook and save it again as the secret DISCORD_WEBHOOK.` : `Discord refused the message (${r.status}).`); }
  throw new Error(why + ' after 5 tries.'); }

/* ---------------- start of a script ---------------- */
/* When something is broken GitHub marks the run red and sends an e-mail. On the timer that happens once per 12 hours, not every 10 minutes; the reason is always in the log. */
export async function start(name, main) { try { await main(); process.exit(0); } catch (e) { console.error('STOPPED: ' + hide(e.message)); let told = false; if (process.env.GITHUB_EVENT_NAME === 'schedule') try { const t = Math.floor(Date.now() / 1000), E = loadState('errors', {}); if (t - (E[name] || 0) < 12 * 3600) told = true; else { E[name] = t; saveState('errors', E); } } catch (x) { /* the memory itself is broken: stay red */ } process.exit(told ? 0 : 1); } }
