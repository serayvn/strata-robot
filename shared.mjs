/* Shared by robot.mjs and news-run.mjs: the memory file (state.json) and the Discord sender. No dependencies, Node 20+.

   import { sendDiscord, loadState, saveState, isQuiet, log } from './shared.mjs';
   const s = loadState('news', { seen: [] });                          // your own part of state.json, nobody else touches it
   await sendDiscord({ content, embeds, files, ping: true });          // 1am-8am Sydney: arrives without a sound (default)
   await sendDiscord({ content, ping: true, quiet: 'hold' })           // 1am-8am: not sent, returns { held: true }, try again later
   await sendDiscord({ content, ping: true, quiet: 'ping' })           // rings at any hour (only for A+ trades)
   await sendDiscord({ content, to: 'news' })                          // the second channel, if there is one
   saveState('news', s);                                               // save after every message, so nothing is sent twice
   DISCORD_WEBHOOK holds one link, or two with a space or a new line between them: first the trades, then the news.
   The workflow saves state.json to the repo after all steps, also when one of them failed.
   A public repo shows state.json and the logs to everyone: keep account size and dollar amounts out of both. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { syd, when, QUIET, NIGHT, isQuiet } from './discord.mjs';
export { syd, when, QUIET, NIGHT, isQuiet };

const sleep = ms => new Promise(r => setTimeout(r, ms)), DIR = path.dirname(fileURLToPath(import.meta.url));

/* ---------------- log: never shows the webhook (logs of a public repo can be read by anyone) ---------------- */
const hooks = () => String(process.env.DISCORD_WEBHOOK || '').split(/[\s,;]+/).filter(Boolean);
export const hide = s => { s = String(s); for (const u of hooks()) s = s.split(u).join('[webhook]'); return s.replace(/webhooks\/[^\s"'<>]+/g, 'webhooks/[hidden]'); };
export const log = (...a) => console.log(hide(a.map(x => (typeof x === 'string' ? x : x instanceof Error ? x.message : JSON.stringify(x))).join(' ')));

/* ---------------- memory: one file, one part per script ---------------- */
const FILE = () => process.env.STATE_FILE || path.join(DIR, 'state.json');
function readAll() { let t; try { t = fs.readFileSync(FILE(), 'utf8'); } catch (e) { return {}; } try { const o = JSON.parse(t); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch (e) { /* below */ } throw new Error('state.json is damaged. Delete it in the repo to start with an empty memory (open trades are then forgotten).'); }
export function loadState(name, base = {}) { return Object.assign(structuredClone(base), readAll()[name]); }
export function saveState(name, value) { const all = readAll(); all[name] = value; const t = JSON.stringify(all, null, 1).replace(/\[\s+([-\d.,\se]+?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, '') + ']') + '\n', f = FILE(); fs.writeFileSync(f + '.tmp', t); fs.renameSync(f + '.tmp', f); }

/* ---------------- Discord ---------------- */
const LINK = /^https:\/\/(\w+\.)?discord(app)?\.com\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+$/, FAKE = /^http:\/\/127\.0\.0\.1:\d+\//;
export function checkWebhook() { const H = hooks(); if (!H.length) throw new Error('The secret DISCORD_WEBHOOK is missing. See the README.'); if (H.length > 2) throw new Error('The secret DISCORD_WEBHOOK holds more than two links. It takes one, or two: first trades, then news.'); H.forEach((u, i) => { if (!LINK.test(u) && !FAKE.test(u)) throw new Error(`${H.length > 1 ? `Link ${i + 1} in the` : 'The'} secret DISCORD_WEBHOOK is not a Discord webhook link. It should start with https://discord.com/api/webhooks/`); }); return H; }
/* payload: { content, embeds, files: [{ name, type, data }], ping, quiet, to, name }. Returns { sent, held, silent, id }. Throws when Discord refuses, without ever showing the link. */
export async function sendDiscord(payload) {
  const p = typeof payload === 'string' ? { content: payload } : payload || {}, q = isQuiet(p.now), H = checkWebhook(), url = p.to === 'news' && H[1] ? H[1] : H[0]; if (q && p.quiet === 'hold') return { sent: false, held: true };
  const ping = !!p.ping && (!q || p.quiet === 'ping'), text = String(p.content || ''), tail = ping ? '\n@everyone' : '', body = { username: p.name || 'Strata', content: (text.length + tail.length > 2000 ? text.slice(0, 1985) + '...' : text) + tail, allowed_mentions: { parse: ping ? ['everyone'] : [] }, flags: (p.embeds ? 0 : 4) | (ping ? 0 : 4096) };   // 4 = no link preview, 4096 = arrives without a sound
  if (p.embeds) body.embeds = p.embeds; let files = (p.files || []).filter(f => f && f.data && f.data.length), why = 'Discord did not take the message';
  /* a message without its picture is better than no message */
  const plain = () => { files = []; body.embeds = (body.embeds || []).map(e => { const o = Object.assign({}, e); if (o.image && /^attachment:/.test(o.image.url)) delete o.image; return o; }); };
  const request = () => { if (!files.length) return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; const F = new FormData(); F.append('payload_json', JSON.stringify(body)); files.forEach((f, i) => F.append(`files[${i}]`, new Blob([f.data], { type: f.type || 'image/png' }), f.name)); return { body: F }; };
  for (let k = 0; k < 5; k++) { let r; try { r = await fetch(url + '?wait=true', Object.assign({ method: 'POST', signal: AbortSignal.timeout(12000) }, request())); } catch (e) { why = 'Discord did not answer'; await sleep(1500 * (k + 1)); continue; }
    if (r.ok) { const j = await r.json().catch(() => ({})); await sleep(400); return { sent: true, held: false, silent: !ping, id: j.id }; }
    if (r.status === 429) { const j = await r.json().catch(() => ({})); why = 'Discord asked to slow down'; await sleep(Math.min(15, +j.retry_after || 2) * 1000 + 200); continue; } if (r.status >= 500) { why = 'Discord answered ' + r.status; await sleep(1500 * (k + 1)); continue; }
    if (files.length && [400, 413, 415].includes(r.status)) { log(`Discord did not take the picture (${r.status}), sending without it`); plain(); continue; }
    throw new Error([401, 403, 404].includes(r.status) ? `Discord doesn't know this webhook link any more (${r.status}). Make a new webhook and save it again as the secret DISCORD_WEBHOOK.` : `Discord refused the message (${r.status}).`); }
  throw new Error(why + ' after 5 tries.'); }

/* changes a message that was sent before, without a sound: old cards shrink, a waiting card gets its new numbers. false = it can't be changed any more (deleted, or another link) */
export async function editDiscord(id, p) { if (!/^\d{5,25}$/.test(String(id || ''))) return false; const H = checkWebhook(), files = (p.files || []).filter(f => f && f.data && f.data.length), body = { content: p.content || '', embeds: p.embeds || [], attachments: [], allowed_mentions: { parse: [] } };
  for (let k = 0; k < 3; k++) { let r; try { let q; if (files.length) { const F = new FormData(); F.append('payload_json', JSON.stringify(body)); files.forEach((f, i) => F.append(`files[${i}]`, new Blob([f.data], { type: f.type || 'image/png' }), f.name)); q = { body: F }; } else q = { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; r = await fetch(`${H[0]}/messages/${id}`, Object.assign({ method: 'PATCH', signal: AbortSignal.timeout(12000) }, q)); } catch (e) { await sleep(1200 * (k + 1)); continue; }
    if (r.ok) { await sleep(300); return true; } if (r.status === 429) { const j = await r.json().catch(() => ({})); await sleep(Math.min(10, +j.retry_after || 2) * 1000 + 200); continue; } if (r.status < 500) { log(`An old message could not be changed (${r.status})`); return false; } await sleep(1200 * (k + 1)); }
  return false; }

/* ---------------- start of a script ---------------- */
/* When something is broken GitHub marks the run red and sends an e-mail. On the timer that happens once per 12 hours, not every 10 minutes; the reason is always in the log. */
export async function start(name, main) { try { await main(); process.exit(0); } catch (e) { console.error('STOPPED: ' + hide(e.message)); let told = false; if (process.env.GITHUB_EVENT_NAME === 'schedule') try { const t = Math.floor(Date.now() / 1000), E = loadState('errors', {}); if (t - (E[name] || 0) < 12 * 3600) told = true; else { E[name] = t; saveState('errors', E); } } catch (x) { /* the memory itself is broken: stay red */ } process.exit(told ? 0 : 1); } }
