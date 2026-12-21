#!/usr/bin/env node
// Bibliothèque de la communauté : vérifie les définitions (library/<catégorie>/*.json) et réunit l'index library/index.json.
//   node tools/library-index.mjs          → écrit library/index.json
//   node tools/library-index.mjs --check  → vérifie seulement (pour les pull requests) ; code de sortie 1 en cas d'erreur
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATS, checkFile } from './library-schema.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'library');
const errors = [], items = [], seen = new Map();
for (const dir of [...Object.keys(CATS), 'packs']) {
  const d = path.join(root, dir); if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter(x => x.endsWith('.json')).sort()) {
    const rel = `library/${dir}/${f}`; let e;
    try { e = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch (err) { errors.push(`${rel} : JSON illisible — ${err.message}`); continue; }
    const r = checkFile(dir, e); r.errors.forEach(m => errors.push(`${rel} : ${m}`));
    for (const it of r.items) {
      // déjà dans la bibliothèque (même catégorie, fabricant, nom) : on garde la première, simple avertissement
      const key = it.cat + '|' + String(it.maker || '').toLowerCase() + '|' + String(it.name || '').toLowerCase();
      if (seen.has(key)) { console.warn(`${rel} : « ${it.name} » déjà présent (${seen.get(key)}), ignoré`); continue; }
      seen.set(key, rel); items.push({ ...it, file: rel });
    }
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
if (process.argv.includes('--check')) { console.log(`${items.length} définition(s) valide(s)`); process.exit(0); }
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify({ version: 1, items }, null, 1) + '\n');
console.log(`library/index.json : ${items.length} définition(s)`);
