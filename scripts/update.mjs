// Met à jour data/auto.json : fil d'actu, foot & mercato, marchés.
// Lancé chaque jour par GitHub Actions (voir .github/workflows/maj.yml). Node 20+, aucune dépendance.
import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('..', import.meta.url);
const read = async (p, d) => { try { return JSON.parse(await readFile(new URL(p, ROOT), 'utf8')); } catch { return d; } };
const FEEDS = await read('config/feeds.json', { actu: [], foot: [] });
const TICKERS = await read('config/tickers.json', []);
const INDICES = await read('config/indices.json', []);
const OLD = await read('data/auto.json', { docs: {} });
const docs = OLD.docs || {};
const NOW = Date.now();
const UA = { 'User-Agent': 'Mozilla/5.0 (FF autonome; +https://github.com)' };

// ---------- outils ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', icirc: 'î', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };
const decode = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = (s) => decode(decode(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')); return m ? m[1] : ''; };
const hash = (s) => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const wib = (t) => new Date(t + 7 * 3600e3); // heure de Bandung
const iso = (t) => wib(t).toISOString().slice(0, 16);
const hhmm = (t) => { const d = wib(t); return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const majTxt = () => { const d = wib(NOW); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}, ${hhmm(NOW)} (heure de Bandung, mise à jour automatique)`; };

async function get(url, type = 'text') {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return type === 'json' ? r.json() : r.text();
}

async function rss(feed) {
  const xml = await get(feed.url);
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map((b) => {
    let link = strip(tag(b, 'link'));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
    const date = Date.parse(strip(tag(b, 'pubDate') || tag(b, 'updated') || tag(b, 'published') || tag(b, 'dc:date'))) || NOW;
    return { titre: strip(tag(b, 'title')), resume: strip(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')), url: link, t: date, feed };
  }).filter((x) => x.titre && /^https:\/\//.test(x.url));
}

async function collect(list) {
  const out = [];
  for (const f of list) {
    try { const items = await rss(f); out.push(...items.slice(0, f.max || 8)); console.log(`ok   ${f.nom} (${items.length})`); }
    catch (e) { console.log(`raté ${f.nom} : ${e.message}`); }
  }
  return out;
}

// ---------- fil d'actu ----------
async function actu() {
  const fresh = await collect(FEEDS.actu);
  const old = (docs['actu/fil'] && docs['actu/fil'].data && docs['actu/fil'].data.items) || [];
  const seen = new Set(old.map((x) => x.source && x.source.url));
  const items = fresh.filter((x) => !seen.has(x.url) && seen.add(x.url)).map((x) => ({
    id: `${(x.feed.categorie || 'actu').toLowerCase().replace(/[^a-z]/g, '')}-${hash(x.url)}`,
    ajout: iso(x.t), heure: hhmm(x.t), categorie: x.feed.categorie || 'Monde',
    titre: cut(x.titre, 140), resume: cut(x.resume, 320), enjeu: '',
    source: { titre: x.feed.nom, url: x.url },
  }));
  const all = items.concat(old).filter((x) => NOW - Date.parse(x.ajout + ':00Z') + 7 * 3600e3 < 48 * 3600e3)
    .sort((a, b) => b.ajout.localeCompare(a.ajout)).slice(0, 40);
  const pv = (docs['actu/fil'] && docs['actu/fil'].data) || {};
  if (all.length) docs['actu/fil'] = { ts: NOW, data: { maj: majTxt(), items: all, en: pv.en || {}, gloss: pv.gloss || {}, expr: pv.expr || {} } };
  console.log(`actu : ${items.length} nouveaux, ${all.length} au total`);
}

// ---------- foot ----------
const CLUBS = ['PSG', 'Paris SG', 'Lille', 'LOSC', 'Marseille', 'OM', 'Lyon', 'OL', 'Monaco', 'Lens', 'Rennes', 'Nice', 'Real Madrid', 'Barça', 'Barcelone', 'Atlético', 'Bayern', 'Dortmund', 'Liverpool', 'Arsenal', 'Chelsea', 'Manchester City', 'Manchester United', 'Tottenham', 'Juventus', 'Inter', 'Milan', 'Naples'];
function footCat(t) {
  if (/mercato|transfert|signe|prolong|recrue|prêt|piste|offre|bon de sortie|clause/i.test(t)) return 'Mercato';
  if (/ligue des champions|\bldc\b|champions league/i.test(t)) return 'LDC';
  if (/bless|forfait|indisponible|opéré|entorse|rupture/i.test(t)) return 'Blessure';
  if (/entraîneur|coach|limog|sélectionneur|banc/i.test(t)) return 'Coach';
  if (/ligue 1|l1\b/i.test(t)) return 'Ligue 1';
  return 'Europe';
}
function footFiab(t, f) {
  if (/officiel|c'est fait|a signé|annonce l'arrivée|communiqué/i.test(t)) return 'Officiel';
  if (/rumeur|selon|piste|intéress|pourrait|envisage|sonde|cible/i.test(t)) return 'Rumeur';
  return f.fiab || 'Analyse';
}
async function foot() {
  const fresh = await collect(FEEDS.foot);
  const prev = (docs['foot/derniere'] && docs['foot/derniere'].data) || {};
  const old = prev.items || [];
  const seen = new Set(old.map((x) => x.source && x.source.url));
  const items = fresh.filter((x) => !seen.has(x.url) && seen.add(x.url)).map((x) => {
    const txt = `${x.titre} ${x.resume}`;
    const d = wib(x.t).toISOString().slice(0, 10);
    return {
      id: `${footCat(txt).toLowerCase()}-${hash(x.url)}`, date: d, cat: footCat(txt),
      clubs: CLUBS.filter((c) => new RegExp(`(^|[^\\p{L}])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u').test(txt)).slice(0, 3),
      fiab: footFiab(txt, x.feed), titre: cut(x.titre, 140), resume: cut(x.resume, 300), source: { titre: x.feed.nom, url: x.url },
    };
  });
  const all = items.concat(old).filter((x) => NOW - Date.parse(x.date) < 14 * 864e5).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
  if (all.length) docs['foot/derniere'] = { ts: NOW, data: { maj: majTxt(), items: all, comptes: prev.comptes || FEEDS.comptes || [] } };
  console.log(`foot : ${items.length} nouveaux`);
}

// ---------- marchés ----------
async function closes(t) {
  for (const y of [t.yahoo, t.yahoo2].filter(Boolean)) {
    try {
      const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?range=1y&interval=1d`, 'json');
      const r = j.chart.result[0], q = r.indicators.quote[0].close;
      const rows = r.timestamp.map((s, i) => [s * 1000, q[i]]).filter((x) => x[1] != null);
      if (rows.length > 20) return { rows, cur: r.meta.currency, src: 'Yahoo Finance', alt: y !== t.yahoo };
    } catch (e) { console.log(`yahoo raté ${y} : ${e.message}`); }
  }
  if (t.stooq) {
    try {
      const csv = await get(`https://stooq.com/q/d/l/?s=${encodeURIComponent(t.stooq)}&i=d`);
      const rows = csv.trim().split('\n').slice(1).map((l) => l.split(',')).map((c) => [Date.parse(c[0]), +c[4]]).filter((x) => x[1]).slice(-260);
      if (rows.length > 20) return { rows, cur: t.devise || '', src: 'Stooq' };
    } catch (e) { console.log(`stooq raté ${t.stooq} : ${e.message}`); }
  }
  return null;
}
const pctv = (a, b) => (a && b ? Math.round((a / b - 1) * 10000) / 100 : null);
const fr = (v, d = 2) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sym = (c) => ({ USD: '$', EUR: '€', GBP: '£' }[c] || c || '');
async function marches() {
  const lignes = [], sources = [];
  for (const t of TICKERS) {
    const c = await closes(t);
    if (!c) { lignes.push({ cle: t.cle, nom: t.nom, quoi: t.quoi, moteurs: t.moteurs, p1m: null, p1a: null, note: 'Cours indisponible aujourd’hui.' }); continue; }
    const r = c.rows, last = r[r.length - 1], prev = r[r.length - 2];
    const at = (days) => { const lim = last[0] - days * 864e5; let v = null; for (const x of r) if (x[0] <= lim) v = x[1]; return v; };
    const p1m = pctv(last[1], at(30)), p1a = r[0][0] <= last[0] - 360 * 864e5 ? pctv(last[1], at(365)) : null, p1j = pctv(last[1], prev && prev[1]);
    const jour = new Date(last[0]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    lignes.push({
      cle: t.cle, nom: t.nom, quoi: t.quoi, moteurs: t.moteurs, p1m, p1a,
      note: `${t.indice && !c.alt ? 'Indice' : 'Cours'} de clôture du ${jour} : ${fr(last[1])} ${sym(c.cur)} (${c.src}${c.alt && t.proxy2 ? ', ' + t.proxy2 : t.proxy ? ', ' + t.proxy : ''}).`,
      recent: p1j != null ? `Dernière séance : ${p1j >= 0 ? '+' : '−'}${fr(Math.abs(p1j))} %. Sur un mois : ${p1m == null ? '—' : (p1m >= 0 ? '+' : '−') + fr(Math.abs(p1m)) + ' %'}.` : '',
    });
    sources.push({ titre: `${c.src} — ${t.nom}`, url: c.src === 'Stooq' ? `https://stooq.com/q/?s=${t.stooq}` : `https://finance.yahoo.com/quote/${encodeURIComponent(c.alt ? t.yahoo2 : t.yahoo)}` });
  }
  if (lignes.some((l) => l.p1m != null)) docs['perf/derniere'] = { ts: NOW, data: { maj: majTxt(), avertissement: 'Chiffres calculés automatiquement à partir des cours de clôture, dans la devise de cotation. Ta performance réelle en euros peut différer.', lignes, sources } };
  console.log(`marchés : ${lignes.filter((l) => l.p1m != null).length}/${lignes.length} lignes`);
}

async function indices() {
  const items = [];
  for (const t of INDICES) {
    const c = await closes(t);
    if (!c) continue;
    const r = c.rows, last = r[r.length - 1], prev = r[r.length - 2];
    const v = pctv(last[1], prev && prev[1]);
    const dec = last[1] < 10 ? 4 : 2;
    items.push({ nom: t.nom, valeur: `${fr(last[1], dec)}${t.devise === '' ? '' : ' ' + sym(t.devise || c.cur)}`.trim(), variation: v == null ? '' : `${v >= 0 ? '+' : '−'}${fr(Math.abs(v))} %`, date: new Date(last[0]).toISOString().slice(0, 10), v });
  }
  if (items.length) docs['marches/indices'] = { ts: NOW, data: { maj: majTxt(), items } };
  console.log(`indices : ${items.length}/${INDICES.length}`);
}

// ---------- agenda (chiffré) ----------
function icsUnfold(s) { return s.replace(/\r?\n[ \t]/g, ''); }
function tzOffset(tz, utcMs) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs;
}
function icsTime(prop) { // prop = {params, value}
  const v = prop.value.trim();
  if (/^\d{8}$/.test(v) || /VALUE=DATE(;|$)/.test(prop.params)) return { allDay: true, ms: Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)) };
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/); if (!m) return null;
  const local = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  if (m[7]) return { ms: local };
  const tz = (prop.params.match(/TZID=([^;:]+)/) || [])[1];
  if (!tz) return { ms: local - 7 * 3600e3 };
  try { const o1 = tzOffset(tz, local); const o2 = tzOffset(tz, local - o1); return { ms: local - o2 }; } catch { return { ms: local - 7 * 3600e3 }; }
}
function parseIcs(txt) {
  const out = [];
  for (const block of icsUnfold(txt).split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0], props = {}, ex = [];
    for (const line of body.split(/\r?\n/)) {
      const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/); if (!m) continue;
      if (m[1] === 'EXDATE') { m[3].split(',').forEach((v) => { const t = icsTime({ params: m[2], value: v }); if (t) ex.push(t.ms); }); continue; }
      if (!props[m[1]]) props[m[1]] = { params: m[2], value: m[3] };
    }
    if (!props.DTSTART || (props.STATUS && /CANCELLED/.test(props.STATUS.value))) continue;
    const s = icsTime(props.DTSTART); if (!s) continue;
    const e = props.DTEND ? icsTime(props.DTEND) : null;
    const txtv = (k) => (props[k] ? props[k].value.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim() : '');
    out.push({ start: s.ms, dur: e ? e.ms - s.ms : 3600e3, allDay: !!s.allDay, titre: txtv('SUMMARY') || '(sans titre)', lieu: txtv('LOCATION'), rrule: props.RRULE ? props.RRULE.value : '', ex, rid: props['RECURRENCE-ID'] ? (icsTime(props['RECURRENCE-ID']) || {}).ms : null, uid: txtv('UID') });
  }
  return out;
}
function expand(ev, from, to) {
  if (!ev.rrule) return ev.start + ev.dur >= from && ev.start <= to ? [ev.start] : [];
  const r = Object.fromEntries(ev.rrule.split(';').map((x) => x.split('=')));
  const step = +(r.INTERVAL || 1), until = r.UNTIL ? (icsTime({ params: '', value: r.UNTIL }) || {}).ms || Infinity : Infinity;
  let count = r.COUNT ? +r.COUNT : Infinity; const res = [];
  const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  if (r.FREQ === 'DAILY' || (r.FREQ === 'WEEKLY' && !r.BYDAY)) {
    const inc = (r.FREQ === 'DAILY' ? 1 : 7) * step * 864e5;
    for (let t = ev.start, n = 0; t <= to && t <= until && n < count; t += inc, n++) if (t + ev.dur >= from && !ev.ex.includes(t)) res.push(t);
  } else if (r.FREQ === 'WEEKLY') {
    const days = r.BYDAY.split(',').map((d) => DAYS[d.slice(-2)]);
    const w0 = ev.start - ((new Date(ev.start + 7 * 3600e3).getUTCDay() + 6) % 7) * 864e5; let n = 0;
    for (let w = w0; w <= to && w <= until && n < count; w += 7 * step * 864e5) {
      for (let k = 0; k < 7; k++) { const t = w + k * 864e5; if (t < ev.start || t > until || n >= count) continue; if (!days.includes(new Date(t + 7 * 3600e3).getUTCDay())) continue; n++; if (t + ev.dur >= from && t <= to && !ev.ex.includes(t)) res.push(t); }
    }
  } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
    const d = new Date(ev.start);
    for (let i = 0, n = 0; n < count; i += step, n++) {
      const t = Date.UTC(d.getUTCFullYear() + (r.FREQ === 'YEARLY' ? i : 0), d.getUTCMonth() + (r.FREQ === 'MONTHLY' ? i : 0), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
      if (t > to || t > until) break; if (t + ev.dur >= from && !ev.ex.includes(t)) res.push(t);
    }
  }
  return res;
}
const b64 = (u8) => Buffer.from(u8).toString('base64');
async function encrypt(obj, pass) {
  const enc = new TextEncoder(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  return { __enc: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}
async function agenda() {
  const url = process.env.GCAL_ICS, pass = process.env.FF_CLE;
  if (!url || !pass) { console.log('agenda : pas configuré (secrets GCAL_ICS et FF_CLE)'); return; }
  const evs = parseIcs(await get(url));
  const from = NOW - 864e5, to = NOW + 45 * 864e5;
  const moved = new Set(evs.filter((e) => e.rid).map((e) => e.uid + '|' + e.rid));
  const items = [];
  for (const e of evs) for (const t of expand(e, from, to)) {
    if (!e.rid && moved.has(e.uid + '|' + t)) continue;
    const d = wib(t), f = wib(t + e.dur);
    items.push({ id: hash(e.uid + t), date: d.toISOString().slice(0, 10), debut: e.allDay ? '' : d.toISOString().slice(11, 16), fin: e.allDay ? '' : f.toISOString().slice(11, 16), titre: e.titre, lieu: e.lieu, journee: e.allDay || undefined });
  }
  items.sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut));
  docs['agenda/evenements'] = { ts: NOW, data: await encrypt({ maj: majTxt(), source: 'Google Agenda', items: items.slice(0, 300) }, pass) };
  console.log(`agenda : ${items.length} événements (chiffrés)`);
}

const only = process.argv[2];
for (const [k, f] of Object.entries({ actu, foot, marches, indices, agenda })) {
  if (only && only !== k) continue;
  try { await f(); } catch (e) { console.log(`${k} : erreur ${e.message}`); }
}
await writeFile(new URL('data/auto.json', ROOT), JSON.stringify({ maj: new Date(NOW).toISOString(), docs }, null, 1));
console.log('data/auto.json écrit');
