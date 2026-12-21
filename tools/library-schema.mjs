// Bibliothèque de la communauté : ce qu'une définition peut contenir (partagé par l'index et le relais)
export const CATS = {
  models: { cat: 'model', fields: { name: 's', maker: 's', kind: 'k', managed: 'b', ru: 'n', eth: 'n', poe: 'n', sfp: 'n', dmxOut: 'n', dmxIn: 'n', univ: 'n', power: 'n', notes: 's' } },
  racks: { cat: 'rack', fields: { name: 's', maker: 's', units: 'n', w: 'n', dp: 'n', notes: 's' } },
  consoles: { cat: 'console', fields: { name: 's', maker: 's', model: 's', params: 'n', ext: 's', extCount: 'n', extParams: 'n', universes: 'n', ethPorts: 'n', dmxIn: 'n', dmxPorts: 'n', protocols: 'a', version: 's', notes: 's' } },
};
export const KINDS = ['console', 'node', 'merger', 'splitter', 'switch', 'dimmer', 'pc', 'media', 'wifi', 'other'];
export const BY_CAT = Object.fromEntries(Object.entries(CATS).map(([dir, C]) => [C.cat, { ...C, dir }]));
export const MAX_PACK = 300;

// une définition : champs connus, valeurs du bon type → { out, errors } ; author hérité d'un lot
export function checkEntry(e, C, author) {
  const errors = [];
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { out: null, errors: ['un objet JSON est attendu'] };
  if (e.cat !== C.cat) errors.push(`"cat" doit valoir "${C.cat}"`);
  if (typeof e.name !== 'string' || !e.name.trim()) errors.push('"name" manquant');
  const out = { cat: C.cat };
  if (author) out.author = author;
  for (const [k, v] of Object.entries(e)) {
    if (k === 'cat' || k === 'oplanfeu') continue;
    if (k === 'author') { if (typeof v !== 'string' || v.length > 60) errors.push('"author" : texte court attendu'); else out.author = v; continue; }
    const ty = C.fields[k]; if (!ty) { errors.push(`champ inconnu "${k}"`); continue; }
    const ok = ty === 's' ? typeof v === 'string' && v.length <= 300 : ty === 'n' ? typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1e6 : ty === 'b' ? typeof v === 'boolean'
      : ty === 'k' ? KINDS.includes(v) : Array.isArray(v) && v.length <= 20 && v.every(x => typeof x === 'string' && x.length <= 20);
    if (!ok) errors.push(`valeur invalide pour "${k}"`); else out[k] = v;
  }
  return { out, errors };
}
// un fichier : une définition (models, racks, consoles) ou un lot (packs) → { items, errors }
export function checkFile(dir, e) {
  if (dir === 'packs') {
    if (!e || e.cat !== 'pack' || !Array.isArray(e.items) || !e.items.length) return { items: [], errors: ['un lot { "cat": "pack", "items": [...] } est attendu'] };
    if (e.items.length > MAX_PACK) return { items: [], errors: [`un lot de ${MAX_PACK} définitions au plus`] };
    const errors = [], items = [], au = typeof e.author === 'string' ? e.author : '';
    if (e.author !== undefined && (typeof e.author !== 'string' || e.author.length > 60)) errors.push('"author" : texte court attendu');
    e.items.forEach((it, i) => { const C = it && BY_CAT[it.cat]; if (!C) { errors.push(`#${i + 1} : "cat" inconnu`); return; } const r = checkEntry(it, C, au); r.errors.forEach(m => errors.push(`#${i + 1} : ${m}`)); if (r.out) items.push(r.out); });
    return { items, errors };
  }
  const C = CATS[dir]; if (!C) return { items: [], errors: [`dossier inconnu "${dir}"`] };
  const r = checkEntry(e, C); return { items: r.out ? [r.out] : [], errors: r.errors };
}
export const slug = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
