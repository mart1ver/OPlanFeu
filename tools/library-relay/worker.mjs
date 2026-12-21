// Relais de la bibliothèque de la communauté : reçoit une définition envoyée par l'appli (sans compte GitHub),
// la vérifie, puis ouvre une pull request sur le dépôt avec le jeton du mainteneur.
//   POST /   { dir: "models" | "racks" | "consoles" | "packs", filename: "x.json", entry: { ... } }
//   → 200 { ok: true, url: "https://github.com/…/pull/12", number: 12 }  ·  4xx/5xx { ok: false, error: "…" }
// Variables : GITHUB_TOKEN (secret : jeton « fine-grained » limité au dépôt, droits Contents et Pull requests en écriture),
// REPO (ex. « mart1ver/OPlanFeu »), BASE (branche, « main » par défaut), ALLOW_ORIGIN (origines permises, séparées par des virgules ;
// ex. « https://mart1ver.github.io »), MAX_PER_HOUR (envois par adresse IP et par heure, 10 par défaut).
import { checkFile, slug } from '../library-schema.mjs';

const HITS = new Map();   // limite simple par adresse (mémoire de l'instance)
const json = (o, status, cors) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors } });
const b64 = s => { const u = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(bin); };

export async function handle(req, env, ip = '') {
  const allow = String(env.ALLOW_ORIGIN || '*').split(',').map(s => s.trim()).filter(Boolean), origin = req.headers.get('origin') || '';
  const okOrigin = allow.includes('*') || allow.includes(origin);
  const cors = { 'access-control-allow-origin': okOrigin ? (allow.includes('*') ? '*' : origin) : 'null', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'vary': 'origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method === 'GET') return json({ ok: true, service: 'oplanfeu-library-relay' }, 200, cors);
  if (req.method !== 'POST') return json({ ok: false, error: 'POST attendu' }, 405, cors);
  if (!okOrigin) return json({ ok: false, error: 'origine refusée' }, 403, cors);
  if (!env.GITHUB_TOKEN || !env.REPO) return json({ ok: false, error: 'relais non configuré' }, 500, cors);
  // limite d'envois
  const now = Date.now(), lim = +env.MAX_PER_HOUR || 10, h = (HITS.get(ip) || []).filter(t => now - t < 3600e3);
  if (ip && h.length >= lim) return json({ ok: false, error: 'trop d’envois, réessayez plus tard' }, 429, cors);
  // la définition
  const raw = await req.text(); if (raw.length > 200e3) return json({ ok: false, error: 'envoi trop gros' }, 413, cors);
  let body; try { body = JSON.parse(raw); } catch { return json({ ok: false, error: 'JSON illisible' }, 400, cors); }
  const dir = String(body.dir || ''), entry = body.entry, r = checkFile(dir, entry);
  if (r.errors.length || !r.items.length) return json({ ok: false, error: 'définition refusée : ' + (r.errors.join(' ; ') || 'vide') }, 422, cors);
  let fn = slug(String(body.filename || '').replace(/\.json$/i, '')) || slug((entry.maker || '') + ' ' + (entry.name || entry.author || 'lot')) || 'definition';
  h.push(now); if (ip) HITS.set(ip, h);
  // GitHub : une branche depuis la base, le fichier, la pull request
  const repo = env.REPO, base = env.BASE || 'main', api = (p, o = {}) => fetch(`https://api.github.com/repos/${repo}${p}`, { ...o, headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'oplanfeu-library-relay', 'x-github-api-version': '2022-11-28', ...(o.body ? { 'content-type': 'application/json' } : {}) } });
  const fail = async (what, res) => json({ ok: false, error: `GitHub (${what}) : ${res.status} ${(await res.text()).slice(0, 200)}` }, 502, cors);
  const ref = await api(`/git/ref/heads/${encodeURIComponent(base)}`); if (!ref.ok) return fail('branche', ref);
  const sha = (await ref.json()).object.sha, branch = `library/${fn}-${now.toString(36)}`;
  // nom de fichier libre sur la base
  for (let i = 0; i < 20; i++) { const name = i ? `${fn}-${i + 1}` : fn, ex = await api(`/contents/library/${dir}/${name}.json?ref=${encodeURIComponent(base)}`); if (ex.status === 404) { fn = name; break; } if (!ex.ok) return fail('fichier', ex); }
  const br = await api('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha }) }); if (!br.ok) return fail('branche', br);
  const items = r.items, who = entry.author ? ` (${String(entry.author).slice(0, 60)})` : '', what = dir === 'packs' ? `${items.length} définition(s)` : `« ${items[0].name} »`;
  const put = await api(`/contents/library/${dir}/${fn}.json`, { method: 'PUT', body: JSON.stringify({ message: `Bibliothèque : ${what}${who}`, content: b64(JSON.stringify(entry, null, 2) + '\n'), branch }) });
  if (!put.ok) return fail('fichier', put);
  const list = items.slice(0, 50).map(e => `- ${e.cat} : ${[e.maker, e.name].filter(Boolean).join(' ')}`).join('\n') + (items.length > 50 ? `\n- … et ${items.length - 50} autres` : '');
  const pr = await api('/pulls', { method: 'POST', body: JSON.stringify({ title: `Bibliothèque : ${what}${who}`, head: branch, base, body: `Proposé depuis OPlanFeu, sans compte GitHub, par le relais de la bibliothèque.\n\n${list}` }) });
  if (!pr.ok) return fail('pull request', pr);
  const p = await pr.json(); return json({ ok: true, url: p.html_url, number: p.number }, 200, cors);
}

// Cloudflare Workers
export default { fetch: (req, env) => handle(req, env, req.headers.get('cf-connecting-ip') || '') };
