// Partie IA de FF autonome (Google Gemini, offre gratuite).
// Rédige le brief du matin, les « Pourquoi ça compte », les scénarios de bourse, la version anglaise
// avec glossaire, et le spot de pari. Lancé après update.mjs. Il faut le secret GEMINI_API_KEY.
import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('..', import.meta.url);
const read = async (p, d) => { try { return JSON.parse(await readFile(new URL(p, ROOT), 'utf8')); } catch { return d; } };
const CFG = Object.assign({ modele: 'gemini-flash-latest', pause_secondes: 13, spot_de_pari: true }, await read('config/ia.json', {}));
const TICKERS = await read('config/tickers.json', []);
const AUTO = await read('data/auto.json', { docs: {} });
const docs = AUTO.docs || {};
const KEY = process.env.GEMINI_API_KEY;
const NOW = Date.now();
const wib = (t) => new Date(t + 7 * 3600e3);
const TODAY = wib(NOW).toISOString().slice(0, 10);
const HOUR = wib(NOW).getUTCHours();
const D = (p) => docs[p] && docs[p].data;
const put = (p, data) => { docs[p] = { ts: Date.now(), data }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;

if (!KEY) { console.log('IA : pas de clé GEMINI_API_KEY, rien à faire.'); process.exit(0); }

const STYLE = `Tu écris pour Brosky Douski, un étudiant francophone en école de commerce (commerce international) à SBM ITB, Bandung, Indonésie, débutant en bourse. Français simple, phrases courtes, tutoiement. Tu restes neutre sur la politique. Tu ne donnes aucun conseil d'achat, de vente ou d'allocation. Tu n'inventes aucun fait ni aucun chiffre : tu t'appuies seulement sur les informations fournies (et sur la recherche Google si elle est disponible). Pas de citations recopiées : reformule.`;

let NOTHINK = true; // on coupe la « réflexion » du modèle quand c'est possible : plus rapide, moins de quota
async function gemini(prompt, { json = true, search = false, maxTokens = 16384, timeout = 300 } = {}) {
  if (calls++) await sleep(CFG.pause_secondes * 1000);
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens } };
  if (json && !search) body.generationConfig.responseMimeType = 'application/json';
  if (search) body.tools = [{ google_search: {} }];
  for (let essai = 0; essai < 3; essai++) {
    if (NOTHINK) body.generationConfig.thinkingConfig = { thinkingBudget: 0 }; else delete body.generationConfig.thinkingConfig;
    let r;
    try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${CFG.modele}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout * 1000) }); }
    catch (e) { if (essai < 1) { console.log(`Gemini trop lent (${e.message}), nouvel essai`); continue; } throw e; }
    const j = await r.json().catch(() => ({}));
    const msg = String((j.error && j.error.message) || '');
    if (r.status === 400 && NOTHINK && /thinking/i.test(msg)) { NOTHINK = false; essai--; continue; }
    if (r.status === 429 || r.status >= 500) {
      console.log(`Gemini ${r.status} : ${msg.slice(0, 160)}`);
      if (/per day|PerDay|daily/i.test(msg) || essai >= 1) throw new Error('quota Gemini atteint pour le moment');
      console.log('nouvel essai dans 60 s'); await sleep(60000); continue;
    }
    if (!r.ok) throw new Error(`Gemini ${r.status} : ${msg}`.slice(0, 300));
    const txt = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((p) => p.text || '').join('');
    const meta = j.candidates && j.candidates[0] && j.candidates[0].groundingMetadata;
    if (!json) return { txt, meta };
    const m = txt.match(/\{[\s\S]*\}/);
    try { return JSON.parse(m ? m[0] : txt); } catch { throw new Error('Réponse Gemini illisible (pas du JSON)'); }
  }
  throw new Error('Gemini indisponible (trop de requêtes)');
}

// ---------- matière première ----------
const fil = D('actu/fil') || { items: [] };
const foot = D('foot/derniere') || { items: [] };
const perf = D('perf/derniere');
const idx = (D('marches/indices') || {}).items || [];
const recentNews = (fil.items || []).slice(0, 30).map((x, i) => `[${i}] (${x.categorie}, ${x.source && x.source.titre}) ${x.titre} — ${x.resume} <${x.source && x.source.url}>`).join('\n');
const idxTxt = idx.map((x) => `${x.nom} : ${x.valeur} (${x.variation}, séance du ${x.date})`).join('\n');
const perfTxt = perf ? perf.lignes.map((l) => `${l.cle} | ${l.nom} | 1 mois ${l.p1m ?? '—'} % | 1 an ${l.p1a ?? '—'} % | ${l.note} ${l.recent || ''}`).join('\n') : '';
const lignes = TICKERS.map((t) => t.nom).join(', ');

// ---------- 1. Brief du matin (une fois par jour) ----------
async function brief() {
  if (D('briefs/' + TODAY)) return console.log('brief : déjà fait aujourd’hui');
  if (!recentNews) return console.log('brief : pas d’actus');
  const v = await gemini(`${STYLE}

Prépare son brief du matin du ${TODAY} (heure de Bandung). Il possède ces lignes : ${lignes}.

ACTUALITÉS DES DERNIÈRES HEURES (numérotées) :
${recentNews}

INDICES (dernière séance) :
${idxTxt}

SES LIGNES :
${perfTxt}

Réponds uniquement en JSON, exactement avec cette forme :
{"actu":[5 objets {"n":<numéro de l'actu utilisée>,"categorie":"<région · thème>","titre":"<titre court>","resume":"<3 à 4 phrases factuelles>","enjeu":"<1 à 2 phrases : pourquoi ça compte, lien avec l'économie, le commerce international ou l'Asie, et ce qui pourrait se passer ensuite>"}],
"marches":{"titre":"<titre du point marchés>","resume":"<5 à 7 phrases sur la dernière séance, avec les chiffres des indices fournis>","notes":{"<nom exact d'un indice>":"<1 phrase : ce qu'il faut retenir>"},"aSuivre":{"texte":"<2 à 3 phrases : ce qui arrive dans les prochains jours et pourquoi ça compte pour ses lignes>","scenarios":{"hausse":"<si … alors …>","baisse":"<si … alors …>"}},"concept":{"titre":"<une notion de finance>","texte":"<4 à 5 phrases pour l'expliquer, avec un exemple tiré de l'actu du jour>"}},
"lignes":{"<cle de la ligne>":{"recent":"<2 phrases : ce qui s'est passé récemment, d'après les chiffres et l'actu>","scenarios":{"haussier":"<si …>","baissier":"<si …>","surveiller":"<le prochain rendez-vous à surveiller, s'il est connu, sinon une chose à suivre>"}}}}
Choisis 5 actus variées et importantes pour lui (régions et thèmes différents). Les chiffres viennent uniquement des données fournies.`);
  const items = fil.items || [];
  const actu = (v.actu || []).filter((a) => items[a.n]).map((a) => ({ categorie: a.categorie, titre: a.titre, resume: a.resume, enjeu: a.enjeu, source: items[a.n].source }));
  const notes = (v.marches && v.marches.notes) || {};
  const m = v.marches || {};
  put('briefs/' + TODAY, {
    date: TODAY, maj: `${TODAY}, ${HOUR} h (heure de Bandung, rédigé par Gemini)`, actu,
    marches: { titre: m.titre, resume: m.resume, indices: idx.map((x) => ({ nom: x.nom, valeur: x.valeur, variation: x.variation, note: notes[x.nom] || '' })), aSuivre: m.aSuivre, concept: m.concept, sources: actu.map((a) => a.source) },
    mensuel: null,
  });
  if (perf && v.lignes) { for (const l of perf.lignes) { const x = v.lignes[l.cle]; if (x) { if (x.recent) l.recent = x.recent; if (x.scenarios) l.scenarios = x.scenarios; } } put('perf/derniere', perf); }
  console.log(`brief : ${actu.length} actus, ${Object.keys(v.lignes || {}).length} lignes commentées`);
}

// ---------- 2. « Pourquoi ça compte » du fil ----------
async function enjeux() {
  const todo = (fil.items || []).filter((x) => !x.enjeu).slice(0, 25);
  if (!todo.length) return console.log('enjeux : rien de nouveau');
  const v = await gemini(`${STYLE}

Pour chaque actu ci-dessous, écris "enjeu" : 1 à 2 phrases qui disent pourquoi ça compte (si possible le lien avec l'économie, le commerce international ou l'Asie) et ce qui pourrait se passer ensuite. Tu peux aussi réécrire "resume" en 2 à 3 phrases simples et claires si celui fourni est trop court ou confus (sinon renvoie-le tel quel).
${todo.map((x) => `id=${x.id} | ${x.titre} — ${x.resume}`).join('\n')}

Réponds uniquement en JSON : {"<id>":{"enjeu":"…","resume":"…"}, …}`);
  let n = 0; for (const x of fil.items) { const e = v[x.id]; if (e && e.enjeu) { x.enjeu = e.enjeu; if (e.resume) x.resume = e.resume; n++; } }
  put('actu/fil', fil); console.log(`enjeux : ${n} ajoutés`);
}

// ---------- 3. Version anglaise + glossaire ----------
const words = (s) => (String(s).toLowerCase().match(/[a-z][a-z'’-]*[a-z]|[a-z]/g) || []).map((w) => w.replace(/’/g, "'"));
async function anglais() {
  const b = D('briefs/' + TODAY);
  const needBrief = b && !b.en;
  fil.en = fil.en || {}; fil.gloss = fil.gloss || {}; fil.expr = fil.expr || {};
  const newFil = (fil.items || []).filter((x) => !fil.en[x.id]).slice(0, 10);
  if (!needBrief && !newFil.length) return console.log('anglais : rien à traduire');
  const src = { brief: needBrief ? { actu: b.actu.map((a) => ({ titre: a.titre, resume: a.resume, enjeu: a.enjeu })), marches: { titre: b.marches.titre, resume: b.marches.resume, aSuivre: b.marches.aSuivre, concept: b.marches.concept } } : null, fil: Object.fromEntries(newFil.map((x) => [x.id, { titre: x.titre, resume: x.resume, enjeu: x.enjeu || '' }])) };
  const v = await gemini(`Tu traduis en anglais britannique simple et naturel (niveau B1-B2, phrases courtes), fidèle au sens (mêmes faits, mêmes chiffres, rien d'ajouté), pour un étudiant francophone qui apprend l'anglais. Nombres à l'anglaise (3.01%, 1.65 billion dollars). Garde les noms propres. Garde exactement les mêmes clés.
Ajoute aussi "expr" : les expressions de plusieurs mots en minuscules (verbes à particule, expressions figées, noms composés, noms propres en plusieurs mots) et leur traduction française.

Texte à traduire (JSON) :
${JSON.stringify(src)}

Réponds uniquement en JSON : {"brief":<même forme que brief, ou null>,"fil":{<mêmes ids>},"expr":{…}}`, { maxTokens: 16384 });
  const gloss = Object.assign({}, v.gloss || {}), expr = v.expr || {};
  if (needBrief && v.brief) { b.en = { actu: v.brief.actu || [], marches: v.brief.marches || {}, mensuel: null, gloss, expr }; }
  for (const [id, e] of Object.entries(v.fil || {})) if (e && e.titre) fil.en[id] = e;
  Object.assign(fil.gloss, gloss); Object.assign(fil.expr, expr);
  // mots oubliés : un appel de rattrapage
  const allTxt = JSON.stringify([b && b.en ? [b.en.actu, b.en.marches] : '', Object.values(fil.en)]);
  const missing = [...new Set(words(allTxt.replace(/"(titre|resume|enjeu|texte|scenarios|hausse|baisse|aSuivre|concept|actu|marches)"/g, ' ')))].filter((w) => !(w in fil.gloss)).slice(0, 700);
  if (missing.length) {
    try {
      const g = await gemini(`Glossaire pour un étudiant francophone qui lit l'actualité économique en anglais. Traduis chaque mot anglais en français, très court (1 à 4 mots), au sens le plus probable dans l'actualité économique. Réponds uniquement en JSON {"mot":"traduction"} avec exactement ces clés : ${JSON.stringify(missing)}`, { maxTokens: 16384 });
      Object.assign(fil.gloss, g); if (b && b.en) Object.assign(b.en.gloss, g);
    } catch (e) { console.log('glossaire de rattrapage raté : ' + e.message); }
  }
  // on garde le glossaire raisonnable
  const keep = new Set(words(JSON.stringify(Object.values(fil.en))));
  for (const k of Object.keys(fil.gloss)) if (!keep.has(k) && Object.keys(fil.gloss).length > 3000) delete fil.gloss[k];
  for (const k of Object.keys(fil.en)) if (!(fil.items || []).some((x) => x.id === k)) delete fil.en[k];
  put('actu/fil', fil); if (needBrief && b.en) put('briefs/' + TODAY, b);
  console.log(`anglais : brief ${needBrief ? 'traduit' : '—'}, ${Object.keys(v.fil || {}).length} actus du fil, ${missing.length} mots au glossaire`);
}

// ---------- 4. Spot de pari ----------
async function spot() {
  if (!CFG.spot_de_pari) return;
  const paris = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date(NOW));
  let res;
  try { res = await gemini(`Nous sommes le ${paris} (heure de Paris). Tu proposes UN spot de pari sportif à Brosky Douski (il parie sur Betclic, suit surtout le foot, en particulier le PSG et Lille). Il veut le pari le plus « sûr » possible avec une cote autour de 1.40. Tu cherches et tu analyses seulement.
1. Avec la recherche Google, trouve les matchs qui commencent entre dans 1 heure et dans 30 heures (Ligue 1, coupes d'Europe, grands championnats européens, puis NBA et tennis).
2. Trouve des cotes réelles (Betclic si possible, sinon un comparateur de cotes) entre 1.30 et 1.55 : victoire du favori, double chance, plus de 1,5 but, vainqueur d'un match de tennis…
3. Vérifie forme récente, blessés et suspendus importants, enjeu, rotation probable. Écarte les pièges.
4. N'invente aucune cote : si tu n'as pas vu la cote sur une vraie page, ne propose rien.
Réponds uniquement en JSON :
{"aucun":false,"match":"…","competition":"…","heure_paris":"<jour et heure>","pari":"…","cote":1.40,"source_cote":"<site où la cote a été vue>","raisons":["2 à 3 raisons factuelles"],"risque":"<le principal risque>","confiance":"faible|moyenne|bonne"}
ou, si rien de convaincant : {"aucun":true,"message":"<une phrase>"}`, { json: false, search: true, maxTokens: 4096 }); }
  catch (e) { put('paris/spot', { aucun: true, message: 'Spot indisponible cette fois (' + e.message + ').', maj: paris, sources: [] }); throw e; }
  const { txt, meta } = res;
  const m = txt.match(/\{[\s\S]*\}/); let v;
  try { v = JSON.parse(m ? m[0] : '{}'); } catch { v = { aucun: true, message: 'Pas de spot lisible cette fois.' }; }
  const sources = ((meta && meta.groundingChunks) || []).map((c) => c.web && { titre: c.web.title, url: c.web.uri }).filter(Boolean).slice(0, 5);
  if (!v.aucun && (!v.cote || !sources.length)) v = { aucun: true, message: 'Aucune cote vérifiable trouvée, donc pas de spot cette fois.' };
  if (v.cote) v.proba = Math.round(100 / v.cote);
  put('paris/spot', Object.assign(v, { maj: paris, sources }));
  console.log(`spot : ${v.aucun ? 'aucun' : v.match + ' @ ' + v.cote}`);
}

for (const [k, f] of Object.entries({ brief, enjeux, spot, anglais })) {
  try { await f(); } catch (e) { console.log(`${k} : erreur ${e.message}`); }
}
// on garde les 10 derniers briefs
Object.keys(docs).filter((k) => k.startsWith('briefs/')).sort().reverse().slice(10).forEach((k) => delete docs[k]);
await writeFile(new URL('data/auto.json', ROOT), JSON.stringify({ maj: new Date().toISOString(), docs }, null, 1));
console.log(`IA : ${calls} appels à Gemini`);
