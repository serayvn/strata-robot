/* Strata early news (23 Dec 2026). Watches the public places where news about BTC, ZEC and gold shows up first,
   and flags an item only while the price has not moved yet. Read-only, no keys, no trading.
   Used by the desktop app (main.js imports it) and by the GitHub robot (node news-run.mjs). */

const DAY = 86400000, H = 3600000, MIN = 60000;
const ORGS_LAB = ['anthropics', 'openai', 'google-deepmind', 'google-research', 'quantumlib'];
const ORGS_ZEC = ['zcash', 'ZcashFoundation', 'valargroup', 'zakura-core', 'ShieldedLabs', 'tachyon-zcash', 'zodl-inc', 'Electric-Coin-Company'];
const ORGS_BTC = ['bitcoin', 'bitcoin-core', 'BlockstreamResearch'];
const day = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const orgQ = L => L.map(o => 'org:' + o).join('+');

/* trust: 3 = first-hand and market moving, 2 = first-hand but smaller, 1 = headline feed */
export const SOURCES = [
  { id: 'gh-labs', name: 'GitHub, AI labs', every: 2, trust: 3, kind: 'gh', url: () => `https://api.github.com/search/repositories?q=${orgQ(ORGS_LAB)}+created:%3E=${day(3)}&sort=updated&order=desc&per_page=50` },
  { id: 'gh-coins', name: 'GitHub, Zcash and Bitcoin teams', every: 4, trust: 3, kind: 'gh', url: () => `https://api.github.com/search/repositories?q=${orgQ([...ORGS_ZEC, ...ORGS_BTC])}+created:%3E=${day(3)}&sort=updated&order=desc&per_page=50` },
  { id: 'gh-zcash', name: 'GitHub, new Zcash projects', every: 10, trust: 1, kind: 'gh', minStars: 15, url: () => `https://api.github.com/search/repositories?q=zcash+created:%3E=${day(5)}&sort=stars&order=desc&per_page=20` },
  { id: 'anthropic', name: 'Anthropic', every: 4, trust: 3, kind: 'sitemap', url: () => 'https://www.anthropic.com/sitemap.xml' },
  { id: 'openai', name: 'OpenAI', every: 3, trust: 3, kind: 'rss', nominal: true, url: () => 'https://openai.com/news/rss.xml' },
  { id: 'google', name: 'Google Research', every: 5, trust: 3, kind: 'rss', url: () => 'https://research.google/blog/rss/' },
  /* the NSA feed is empty (0 items). Hacker News shows new NSA, CISA, lab and paper pages within minutes and needs no key */
  { id: 'hn', name: 'Hacker News, first-hand links', every: 2, trust: 3, kind: 'hn', url: () => 'https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=200' },
  { id: 'nist', name: 'NIST', every: 8, trust: 3, kind: 'rss', nominal: true, url: () => 'https://www.nist.gov/news-events/news/rss.xml' },
  { id: 'wh', name: 'White House', every: 5, trust: 3, kind: 'rss', url: () => 'https://www.whitehouse.gov/presidential-actions/feed/' },
  { id: 'fed', name: 'Federal Reserve', every: 4, trust: 3, kind: 'rss', url: () => 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { id: 'sec', name: 'SEC', every: 6, trust: 3, kind: 'rss', url: () => 'https://www.sec.gov/news/pressreleases.rss' },
  { id: 'edgar', name: 'SEC filings', every: 10, trust: 2, kind: 'edgar', url: () => `https://efts.sec.gov/LATEST/search-index?q=%22zcash%22&dateRange=custom&startdt=${day(2)}&enddt=${day(-1)}` },
  { id: 'eprint', name: 'Cryptography papers', every: 12, trust: 2, kind: 'rss', url: () => 'https://eprint.iacr.org/rss/rss.xml' },
  { id: 'zforum', name: 'Zcash forum', every: 2, trust: 2, coin: 'ZEC', kind: 'rss', url: () => 'https://forum.zcashcommunity.com/latest.rss' },
  { id: 'zfnd', name: 'Zcash Foundation', every: 8, trust: 2, coin: 'ZEC', kind: 'rss', url: () => 'https://zfnd.org/feed/' },
  { id: 'zodl', name: 'Zcash wallet team', every: 3, trust: 2, coin: 'ZEC', kind: 'rss', url: () => 'https://zodl.com/feed/' },
  { id: 'gh-zebra', name: 'Zcash node releases', every: 3, trust: 3, coin: 'ZEC', kind: 'rss', url: () => 'https://github.com/ZcashFoundation/zebra/releases.atom' },
  { id: 'tree', name: 'Headlines', every: 1, trust: 1, kind: 'tree', url: () => 'https://news.treeofalpha.com/api/news?limit=60' }
];

const RX = {
  ZEC: /\bzcash\b|\$zec\b|\bZEC\b|\bzebrad?\b.*\bzcash|\bsapling pool\b|\btachyon\b(?=.*(zcash|shield|cryptograph))/i,
  BTC: /\bbitcoin\b|\$btc\b|\bBTC\b/i,
  GOLD: /\bgold (price|prices|reserves?|bullion|bars?|imports?|exports?|tariffs?|futures|standard)\b|\bbullion\b|\bcentral banks?\b.{0,60}\bgold\b|\bXAU\b/i,
  QUANT: /post-?quantum|\bquantum\b.{0,40}\b(attack|computer|computing|threat|resist|safe|proof|algorithm|circuit|break)|\bPQC\b|elliptic.?curve|\bECDSA\b|secp256k1|cryptograph|\blattice\b|zero.?knowledge|\bsignature scheme|\bShor'?s?\b/i,
  CRYPTO: /\bcrypto\b|\bcrypto-/i,
  LABGOV: /\b(anthropic|openai|deepmind|google|ibm|nsa|nist|cisa|white house|treasury|national security agency)\b.{0,60}\b(publish|releas|disclos|warn|urge|announc|order|advis|unveil|open.?sourc)/i,
  ACT: /publish|releas|announc|disclos|warn|urges?|orders?|bans?\b|approv|reject|sanction|hack|exploit|breach|vulnerab|emergency|halts?|reserve|files? (for|with)|to (buy|sell|launch|list|delist)|adds?\b|delist|lists?\b|partner|acquir|seiz|lawsuit|sues/i,
  BREAK: /\b(break|breaks|broken|breaking|attack|attacks|recover|recovery|weakness|vulnerab|exploit|insecure|collision|forg(e|ery))/i,
  ZHOT: /\bpaus|\bhalt|disabl|emergency|vulnerab|exploit|critical|hard fork|soft fork|network upgrade|activat|mainnet|\bETF\b|partnership|exchange listing|audit|\bNU\d|quantum recovery/i,
  DULL: /\[RFC\]|grant (proposal|application)|poll|election|meeting minutes|community grants (committee )?election|weekly update|digest|newsletter|feedback program|pool fee|mining pool|price prediction|price analysis|how to buy/i,
  LAW: /digital assets?\b|crypto-?assets?\b|cryptocurrenc|\bcrypto\b|\bbitcoin\b|stablecoin|blockchain/i,
  CODE: /post-?quantum|\bPQC\b|cryptograph|elliptic.?curve|\bECDSA\b|\bECDLP\b|secp256k1|discrete.?log|signature scheme|crypto-?notes|quantum.{0,40}\b(vulnerab|attack|threat|resist|safe|break|factor)/i,
  CURVE: /elliptic.?curve|\bECC\b|\bECDLP\b|\bECDSA\b|secp256k1|discrete.?log/i,
  CRACK: /quantum attacks?\b|sub-?exponential|quasi-?poly|polynomial.time|\bL\[|\bbreak(s|ing)?\b|broken|weakness|qubits?\b|algorithms? for (the )?(elliptic|discrete)|in \d+ (days|hours|minutes)/i,
  ZBAD: /critical|emergency|vulnerab|counterfeit|exploit|soundness|\bdisabl|\bhalt|coordinated .{0,20}upgrade|reviewed with/i,
  ZLAW: /\bSEC\b|investigation|\bETF\b.{0,20}(approv|launch|live)|(approv|launch).{0,20}\bETF\b|delist|monitoring tag/i,
  ZBIG: /post-?quantum|quantum recover|new shielded pool|bonsai/i,
  FIRST: /(^|\/\/|\.)(nsa\.gov|cisa\.gov|nist\.gov|whitehouse\.gov|sec\.gov|federalreserve\.gov|anthropic\.com|openai\.com|research\.google|blog\.google|quantumai\.google|security\.googleblog\.com|zfnd\.org|zodl\.com|forum\.zcashcommunity\.com|bitcoincore\.org)\/|github\.com\/(anthropics|openai|google-deepmind|google-research|quantumlib|zcash|ZcashFoundation|zakura-core|ShieldedLabs|valargroup)\//i,
  OLD: /\((19|20)\d\d\)|^(show|ask|tell) hn/i,
  MACRO: /strategic (bitcoin )?reserve|digital asset|stablecoin|bitcoin|tariff|gold|federal open market committee|fomc statement|federal funds|emergency|crypto/i
};
const un = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;/g, "'").replace(/&#8211;|&#8212;/g, '-').replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(+n); } catch (e) { return ''; } }).replace(/\s+/g, ' ').trim();
const tag = (b, k) => { const m = new RegExp('<' + k + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + k + '>', 'i').exec(b); return m ? un(m[1]) : ''; };

/* every source becomes a list of { id, title, body, link, t } with t in ms (0 when the source gives no time) */
export function parse(src, text) {
  const out = [];
  if (src.kind === 'rss') { for (const b of text.split(/<(?:item|entry)[\s>]/i).slice(1, 80)) { const link = tag(b, 'link') || (/<link[^>]*href="([^"]+)"/i.exec(b) || [])[1] || tag(b, 'guid'), title = tag(b, 'title'); if (title) out.push({ id: src.id + '|' + (link || title), title, body: (tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')).slice(0, 1200), link, t: Date.parse(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'dc:date') || tag(b, 'updated')) || 0 }); } return out; }
  if (src.kind === 'sitemap') { for (const m of text.matchAll(/<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)) { const slug = m[1].replace(/\/$/, '').split('/').pop().replace(/[-_]+/g, ' '); out.push({ id: src.id + '|' + m[1], title: slug.charAt(0).toUpperCase() + slug.slice(1), body: '', link: m[1], t: Date.parse(m[2] || '') || 0 }); } return out; }
  const j = JSON.parse(text);
  if (src.kind === 'gh') { for (const r of j.items || []) { if (src.minStars && !(r.stargazers_count >= src.minStars)) continue; out.push({ id: src.id + '|' + r.full_name, title: `New project ${r.full_name}`, body: [r.description, (r.topics || []).join(' ')].filter(Boolean).join(' '), link: r.html_url, t: Date.parse(r.created_at) || 0, repo: r.full_name, org: (r.owner || {}).login }); } return out; }
  if (src.kind === 'hn') { for (const h of j.hits || []) { const title = un(h.title); if (title && h.url) out.push({ id: src.id + '|' + h.url.replace(/[?#].*$/, ''), title, body: '', link: h.url, t: (+h.created_at_i || 0) * 1000 }); } return out; }
  if (src.kind === 'edgar') { for (const h of (j.hits && j.hits.hits) || []) { const s = h._source || {}, form = s.form || (s.root_forms || [])[0] || ''; out.push({ id: src.id + '|' + h._id, title: `${(s.display_names || ['A company'])[0].replace(/\s*\(CIK.*$/, '')} filed a ${form} that names Zcash`, body: '', link: `https://www.sec.gov/Archives/edgar/data/${+((s.ciks || [''])[0]) || ''}/${String(s.adsh || '').replace(/-/g, '')}/${String(h._id).split(':')[1] || ''}`, t: 0, form }); } return out; }
  if (src.kind === 'tree') { for (const r of Array.isArray(j) ? j : []) { const title = un(r.title || r.en || ''); if (title) out.push({ id: src.id + '|' + r._id, title, body: '', link: r.url || r.link || '', t: +r.time || 0, imp: +r.importance || 0, from: r.source || '' }); } return out; }
  return out;
}

/* does it name one of his markets, and is it the kind of thing that moves them? null = ignore */
export function classify(src, it) {
  const T = it.title + ' ' + (it.body || ''), c = new Set(); if (RX.DULL.test(it.title)) return null;
  const z = RX.ZEC.test(T), b = RX.BTC.test(T), g = RX.GOLD.test(T), q = RX.QUANT.test(T); let why = '';
  if (z) c.add('ZEC'); if (b) c.add('BTC'); if (g) c.add('GOLD');
  const law = RX.LAW.test(T), code = RX.CODE.test(T);
  if (src.id === 'gh-labs' || src.id === 'anthropic' || src.id === 'openai' || src.id === 'google' || src.id === 'nist') { if (!(z || b || code || (law && src.id !== 'nist'))) return null; c.add('BTC'); c.add('ZEC'); why = z || b ? 'names the coin' : 'about the cryptography coins rely on'; }
  else if (src.id === 'hn') { const t1 = it.title; if (RX.OLD.test(t1)) return null; const crack = RX.CURVE.test(t1) && RX.CRACK.test(t1), first = RX.FIRST.test(it.link || ''); if (!(crack || (first && (RX.CODE.test(t1) || RX.ZEC.test(t1) || /crypto (reserve|assets?)|digital asset|bitcoin reserve/i.test(t1))))) return null; c.add('BTC'); c.add('ZEC'); why = crack ? 'claims progress in breaking coin signatures' : 'first-hand page, just posted'; }
  else if (src.id === 'gh-coins') { if (ORGS_ZEC.some(o => o.toLowerCase() === String(it.org || '').toLowerCase())) c.add('ZEC'); else c.add('BTC'); why = 'new project from the coin’s own developers'; }
  else if (src.id === 'gh-zcash') { c.add('ZEC'); why = 'new Zcash project getting attention'; }
  else if (src.id === 'wh') { c.clear(); const crypt = /cryptograph|quantum comput/i.test(T); if (law) c.add('BTC'); if (crypt) { c.add('BTC'); c.add('ZEC'); } if (/\bbullion\b|gold bars?|reciprocal tariff|federal reserve/i.test(T)) c.add('GOLD'); if (!c.size) return null; why = 'White House, first-hand'; }
  else if (src.id === 'sec') { if (/\b(charges?|charged|fraud|scheme|obtains|judgment|sentenced|settle|steal|fake)/i.test(it.title)) return null; if (!(law || z || b || /trust shares|exchange-traded product|\bETPs?\b/i.test(it.title))) return null; c.add('BTC'); why = 'SEC, first-hand'; }
  else if (src.id === 'fed') { if (/^minutes of|meeting schedule|enforcement action|approval of (the )?application/i.test(it.title)) return null; if (law || /novel activit/i.test(it.title)) c.add('BTC'); if (/emergency|unscheduled|inter-?meeting|statement (from|by|on) chair|discount rate (cut|change)|subpoena/i.test(it.title)) { c.add('BTC'); c.add('GOLD'); } if (!c.size) return null; why = 'Fed, first-hand'; }
  else if (src.id === 'edgar') { if (!/^(8-K|S-1|S-3|N-1A|485|19B-4|424|SC 13|10-K)/i.test(it.form || '')) return null; c.add('ZEC'); why = 'company filing'; }
  else if (src.id === 'eprint') { if (!(RX.CURVE.test(it.title) && RX.CRACK.test(it.title)) && !(/bitcoin|zcash|cryptocurrenc/i.test(it.title) && /quantum.{0,30}(vulnerab|steal|broken|attack)|\bbroken\b|be broken/i.test(it.title))) return null; c.clear(); c.add('BTC'); c.add('ZEC'); why = 'paper on breaking coin signatures'; }
  else if (src.id === 'zforum' || src.id === 'zodl' || src.id === 'zfnd' || src.id === 'gh-zebra') { const X = src.id === 'gh-zebra' ? T : it.title; if (/grant|retroactive|proposal:|bounty|sponsor|poll|office hours|\?$/i.test(it.title) || !(RX.ZBAD.test(X) || RX.ZLAW.test(X) || RX.ZBIG.test(X))) return null; c.clear(); c.add('ZEC'); why = RX.ZBAD.test(X) ? 'Zcash security notice' : 'from the Zcash teams'; }
  else if (src.id === 'tree') { const gov = /usgov/i.test(it.from), act = RX.ACT.test(it.title), ps = /quantum|cryptograph|encrypt|elliptic|secp256k1/i.test(T);
    if (/\b(jump(ed|s)?|surge[sd]?|soars?|rall(y|ies|ied)|plunge[sd]?|drops?|falls?|fell|rose|rises|climbs?|gains?|nears?|heads for|outlook|prediction|liquidat|whale|bought \d|bags?\b|trading pair|up \d|down \d|\d+ ?%)/i.test(it.title)) return null;
    if (!((z && (act || ps)) || (g && act && (gov || /central bank/i.test(T))) || (ps && act && RX.LABGOV.test(T)) || (b && act && (gov || /strategic (bitcoin )?reserve|executive order|\betf\b.*(approv|reject)|(approv|reject).*\betf\b/i.test(T))))) return null; if (!c.size) { c.add('BTC'); c.add('ZEC'); } why = 'headline'; }
  else return null;
  /* big = worth a ping: first-hand from a lab, government or the coin's own developers about the coin or its cryptography, or an emergency. The rest is only listed */
  const alarm = /\bpaus|\bhalt|disabl|emergency|vulnerab|exploit|critical|hacked|stolen|hard fork|chain split|counterfeit/i.test(it.title), sec = /quantum|cryptograph|encrypt|elliptic|secp256k1|\bECDSA\b|zcash|bitcoin|lattice/i.test(T);
  const big = (src.trust === 3 && src.id !== 'fed' && sec && !/^(gh-coins)$/.test(src.id)) || (src.id === 'gh-coins' && sec && !!it.body) || (src.id === 'fed' && /emergency|unscheduled|intermeeting/i.test(T)) || (src.trust === 2 && alarm) || (src.id === 'tree' && ((sec && RX.LABGOV.test(T)) || (z && alarm)));
  const coins = ['BTC', 'ZEC', 'GOLD'].filter(k => c.has(k)); return coins.length ? { coins, why, trust: src.trust, q, big: !!big } : null;
}

/* price when the news came out against price now. Moved = too late */
/* 23 Dec 2026: .7 and 1.5 marked the Orchard notice of 4 June as too late (-1.8% at 5 min, -33% at 12 h). In 1,528 bursts only jumps over 4% were bad to join (judgement, not proven) */
export const LIMIT = { BTC: 1.5, ZEC: 4, GOLD: 0.35 };
export async function moves(coins, t, fetcher) {
  const out = {}; await Promise.all(coins.map(async c => { try { let b = null; const from = Math.max(t - 2 * MIN, Date.now() - 12 * H);
    if (c === 'GOLD') { const r = await fetcher('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval: '1m', startTime: from, endTime: Date.now() } }) }); b = (await r.json()).map(x => [+x.t, +x.c]); }
    else { const r = await fetcher(`https://data-api.binance.vision/api/v3/klines?symbol=${c}USDT&interval=1m&startTime=${from}&limit=1000`); b = (await r.json()).map(x => [+x[0], +x[4]]); }
    if (b && b.length) out[c] = { was: b[0][1], now: b[b.length - 1][1], pct: +((b[b.length - 1][1] / b[0][1] - 1) * 100).toFixed(2) }; } catch (e) { /* no price: leave it out */ } })); return out;
}

/* st = { seen: {id: ms}, base: {src: 1}, next: {src: ms}, tag: {src: {etag, mod}}, items: [...] } and is kept by the caller between runs */
export async function poll(st, opt = {}) {
  const now = Date.now(), fetcher = opt.fetch || fetch, log = opt.log || (() => {}); st.seen = st.seen || {}; st.base = st.base || {}; st.next = st.next || {}; st.tag = st.tag || {}; st.items = st.items || []; const fresh = [], ok = [], bad = [];
  await Promise.all(SOURCES.filter(s => (opt.all || (st.next[s.id] || 0) <= now) && !(opt.skip || []).includes(s.id)).map(async s => {
    st.next[s.id] = now + s.every * MIN - 5000; const tg = st.tag[s.id] || {}, hd = { 'user-agent': opt.ua || 'Strata early news (personal use)', accept: s.kind === 'gh' ? 'application/vnd.github+json' : '*/*' }; if (tg.etag) hd['if-none-match'] = tg.etag; if (tg.mod) hd['if-modified-since'] = tg.mod; if (s.kind === 'gh' && opt.token) hd.authorization = 'Bearer ' + opt.token;
    try { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000), r = await fetcher(s.url(), { headers: hd, signal: ac.signal }); if (r.status === 304) { clearTimeout(tm); ok.push(s.id); return; } if (!r.ok) { clearTimeout(tm); bad.push(s.id + ' ' + r.status); if (r.status === 403 || r.status === 429) st.next[s.id] = now + 15 * MIN; return; }
      const text = (await r.text()).slice(0, 4000000); clearTimeout(tm); if (s.kind !== 'gh' && s.kind !== 'edgar') st.tag[s.id] = { etag: r.headers.get('etag') || '', mod: r.headers.get('last-modified') || '' };
      const L = parse(s, text), first = !st.base[s.id]; if (!L.length && s.kind !== 'gh' && s.kind !== 'edgar') { bad.push(s.id + ' empty'); return; } st.base[s.id] = 1; ok.push(s.id);
      for (const it of L) { if (st.seen[it.id]) continue; st.seen[it.id] = now; if (s.nominal) it.t = 0; const age = it.t ? now - it.t : 0; if (first && !(it.t && age < 90 * MIN)) continue; if (it.t && age > 6 * H) continue; const k = classify(s, it); if (k) fresh.push(Object.assign({ src: s.id, name: s.name, at: now }, it, k, { t: it.t || now })); } } catch (e) { bad.push(s.id + ' ' + (e.name === 'AbortError' ? 'slow' : e.message).slice(0, 40)); } }));
  /* a new repo rarely says what is inside: look at its readme once */
  for (const it of fresh.filter(x => x.repo).slice(0, 6)) try { const r = await fetcher(`https://raw.githubusercontent.com/${it.repo}/HEAD/README.md`); if (r.ok) { const x = (await r.text()).slice(0, 60000); if (RX.ZEC.test(x) && !it.coins.includes('ZEC')) it.coins.push('ZEC'); if (RX.BTC.test(x) && !it.coins.includes('BTC')) it.coins.push('BTC'); it.body = (it.body ? it.body + '. ' : '') + un(x.replace(/[#*`>\[\]()!_]/g, ' ')).slice(0, 240); } } catch (e) { /* */ }
  /* one story, several places: keep the first */
  const words = s => new Set(String(s).toLowerCase().match(/[a-z0-9]{4,}/g) || []), same = (a, b) => { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)) > 0.8 && n >= 3; };
  const list = []; for (const it of fresh.sort((a, b) => b.trust - a.trust || a.t - b.t)) { if (st.items.concat(list).some(o => now - o.at < 12 * H && same(o.title, it.title))) continue; it.mv = await moves(it.coins, it.t, fetcher); it.late = Object.keys(it.mv).length > 0 && Object.entries(it.mv).every(([c, m]) => Math.abs(m.pct) >= LIMIT[c]); list.push(it); }
  st.items = list.concat(st.items).slice(0, 60); for (const k of Object.keys(st.seen)) if (now - st.seen[k] > 20 * DAY) delete st.seen[k]; log(`news: ok ${ok.length}, bad ${bad.join(', ') || 'none'}, new ${list.length}`); st.ok = ok; st.bad = bad; st.last = now; return list;
}
