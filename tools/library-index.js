#!/usr/bin/env node
// Bibliothèque de la communauté : vérifie les définitions (library/<catégorie>/*.json) et réunit l'index library/index.json.
//   node tools/library-index.js          → écrit library/index.json
//   node tools/library-index.js --check  → vérifie seulement (pour les pull requests) ; code de sortie 1 en cas d'erreur
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', 'library');
const CATS = {
  models: { cat: 'model', fields: { name: 's', maker: 's', kind: 'k', managed: 'b', ru: 'n', eth: 'n', poe: 'n', sfp: 'n', dmxOut: 'n', dmxIn: 'n', univ: 'n', power: 'n', notes: 's' } },
  racks: { cat: 'rack', fields: { name: 's', maker: 's', units: 'n', w: 'n', dp: 'n', notes: 's' } },
  consoles: { cat: 'console', fields: { name: 's', maker: 's', model: 's', params: 'n', ext: 's', extCount: 'n', extParams: 'n', universes: 'n', ethPorts: 'n', dmxIn: 'n', dmxPorts: 'n', protocols: 'a', version: 's', notes: 's' } },
};
const KINDS = ['console', 'node', 'merger', 'splitter', 'switch', 'dimmer', 'pc', 'media', 'wifi', 'other'];
const errors = [], items = [], seen = new Map();
for (const [dir, C] of Object.entries(CATS)) {
  const d = path.join(root, dir); if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter(x => x.endsWith('.json')).sort()) {
    const rel = `library/${dir}/${f}`, bad = m => errors.push(`${rel} : ${m}`);
    let e; try { e = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch (err) { bad('JSON illisible — ' + err.message); continue; }
    if (!e || typeof e !== 'object' || Array.isArray(e)) { bad('un objet JSON est attendu'); continue; }
    if (e.cat !== C.cat) bad(`"cat" doit valoir "${C.cat}"`);
    if (typeof e.name !== 'string' || !e.name.trim()) bad('"name" manquant');
    const out = { cat: C.cat, file: rel };
    for (const [k, v] of Object.entries(e)) {
      if (k === 'cat' || k === 'oplanfeu') continue;
      if (k === 'author') { if (typeof v !== 'string' || v.length > 60) bad('"author" : texte court attendu'); else out.author = v; continue; }
      const ty = C.fields[k]; if (!ty) { bad(`champ inconnu "${k}"`); continue; }
      const ok = ty === 's' ? typeof v === 'string' && v.length <= 300 : ty === 'n' ? typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1e6 : ty === 'b' ? typeof v === 'boolean'
        : ty === 'k' ? KINDS.includes(v) : Array.isArray(v) && v.every(x => typeof x === 'string' && x.length <= 20);
      if (!ok) bad(`valeur invalide pour "${k}"`); else out[k] = v;
    }
    const key = C.cat + '|' + String(e.maker || '').toLowerCase() + '|' + String(e.name || '').toLowerCase();
    if (seen.has(key)) bad(`même fabricant et même nom que ${seen.get(key)}`); else seen.set(key, rel);
    items.push(out);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
if (process.argv.includes('--check')) { console.log(`${items.length} définition(s) valide(s)`); process.exit(0); }
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify({ version: 1, items }, null, 1) + '\n');
console.log(`library/index.json : ${items.length} définition(s)`);
