// Chaque vue s'affiche sans erreur avec le dossier de test ; plan, 3D et dossier complet produisent quelque chose
const { test, expect, openCfg, loadSynthetic } = require('./helpers');

// le plan se redessine encore juste après l'ouverture (formes des projecteurs chargées à part) : on attend qu'il ne bouge plus
async function planStable(page) {
  let prev = null;
  await expect.poll(async () => {
    const h = await page.evaluate(() => { const p = document.querySelector('#planPages svg'); return p ? p.innerHTML.length + ':' + document.querySelectorAll('#planPages .pfx').length : ''; });
    const same = h && h === prev; prev = h; return same;
  }, { intervals: [300], timeout: 20000 }).toBe(true);
}

const TABS = { fixtures: ['pv', ['table', 'sheet']], plan: [], rigging: ['rv', ['points']], elec: ['ev', ['lines']], syno: ['sv', ['elec', 'net']], net: ['nv', ['console', 'univ', 'dmx', 'net']], inventory: ['iv', ['inv', 'gdtf', 'parc', 'ecart']], labels: ['lv', ['fx', 'heads', 'elec', 'dmx', 'net']], dossier: [] };

for (const [tab, [attr, subs] = []] of Object.entries(TABS)) {
  test(`vue ${tab}${subs ? ' et ses sous-vues' : ''}`, async ({ page }) => {
    await loadSynthetic(page); await openCfg(page);
    await page.click(`#tabs button[data-v=${tab}]`);
    await expect(page.locator('#view')).not.toBeEmpty();
    for (const s of subs || []) {
      await page.click(`#view [data-${attr}=${s}]`);
      await expect(page.locator(`#view [data-${attr}=${s}]`)).toHaveClass(/on/);
      await expect(page.locator('#view')).not.toContainText('undefined');
    }
  });
}

test('plan : un projecteur dessiné et une étiquette par projecteur, taille des étiquettes réglable', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages svg')).toBeVisible();
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const f1 = await page.locator('#planPages .plab text').first().getAttribute('font-size');
  await page.locator('[data-pl=labSize]').fill('200'); await page.locator('[data-pl=labSize]').dispatchEvent('change');
  await expect.poll(async () => +(await page.locator('#planPages .plab text').first().getAttribute('font-size'))).toBeCloseTo(+f1 * 2, 1);
});

test('3D : la scène se construit avec les faisceaux', async ({ page }) => {
  test.setTimeout(90_000);
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=v3d]');
  await expect(page.locator('#v3 canvas')).toBeVisible({ timeout: 45000 });
  const n = await page.evaluate(() => ({ items: V3.items.filter(it => it.f).length, beams: [...V3.beamInfo.values()].filter(Boolean).length }));
  expect(n.items).toBe(24); expect(n.beams).toBe(3);
});

test('dossier complet : couverture, plan, patch, accroches, inventaire', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=dossier]');
  const h = await page.locator('#dosPages h2').allTextContents();
  for (const k of ['Accroches et charges', 'Types et inventaire']) expect(h.join('|')).toContain(k);
  await expect(page.locator('#dosPages .cover')).toHaveCount(1);
  await expect(page.locator('#dosPages svg').first()).toBeVisible();
});

test('étiquettes : une par projecteur, tête de perche, lignes, réseau', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [{ id: 'b1', name: 'TD1', supply: 'tri', amps: 63 }], lines: [{ id: 'l1', name: 'G1', board: 'TD1', kind: 'grada', phase: 'L1', amps: 16, dest: 'P2 Milieu' }],
      dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }], devices: [{ id: 'v1', name: 'Node 1', kind: 'node', ip: '2.0.0.10', vlan: 10, sw: 'SW1', port: '4' }], consoles: [] };
  }); await openCfg(page);
  await page.click('#tabs button[data-v=labels]');
  await page.click('#view [data-lv=fx]');
  await expect(page.locator('#docPages .lbl, #docPages [class*=lab]').first()).toBeVisible();
  await page.click('#view [data-lv=heads]'); await expect(page.locator('#rigPages .phead')).toHaveCount(3);   // le sol est exclu par défaut
  await page.click('#view [data-lv=elec]'); await expect(page.locator('#view .lab')).toHaveCount(2);
  await page.click('#view [data-lv=dmx]'); await expect(page.locator('#view .lab.dmx')).toHaveCount(2);
  await page.click('#view [data-lv=net]'); await expect(page.locator('#view .lab.net')).toContainText('2.0.0.10');
  // depuis Accroches, le lien mène aux étiquettes de tête
  await page.click('#tabs button[data-v=rigging]'); await page.click('#view [data-golab=heads]');
  await expect(page.locator('#view [data-lv=heads]')).toHaveClass(/on/);
});

test('plan : les six vues (dessus, dessous, face, lointain, jardin, cour)', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const firstX = {};
  for (const v of ['top', 'bottom', 'front', 'back', 'jardin', 'cour']) {
    await page.click(`#view [data-pvbase=${v}]`);
    await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
    // le projecteur 101 (le plus à jardin de la perche du lointain) : à gauche vu de dessus et de face, à droite vu de dessous et du lointain
    firstX[v] = await page.evaluate(() => { const b = document.querySelector(`#planPages .pfx[data-k="f:${state.d.fixtures[0].uid}"]`).getBBox(); return b.x + b.width / 2; });
  }
  expect(firstX.top).toBeLessThan(firstX.bottom);
  expect(firstX.front).toBeLessThan(firstX.back);
});

test('patch : la feuille de patch est dans l’onglet Patch', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#view [data-pv=sheet]');
  await expect(page.locator('#docPages .sheet').first()).toBeVisible();
  await expect(page.locator('#docPages')).toContainText('101');
  await expect(page.locator('#q')).toBeHidden();
  await page.click('#view [data-pv=table]');
  await expect(page.locator('#view tbody tr')).toHaveCount(24);
});

test('synoptiques : électrique et réseau / DMX', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [{ id: 'b1', name: 'TD1', supply: 'tri', amps: 63 }], lines: [{ id: 'l1', name: 'G1', board: 'TD1', kind: 'grada', phase: 'L1', amps: 16, dest: 'P2 Milieu' }],
      dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }, { id: 'd2', name: 'DMX B', src: 'Node 1', port: 2, universe: 2, dest: 'P3 Face' }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch', ip: '2.0.0.2' }, { id: 'v1', name: 'Node 1', kind: 'node', ip: '2.0.0.10', sw: 'SW1', port: '4' }, { id: 'c', name: 'MA3', kind: 'console', ip: '2.0.0.1', sw: 'SW1', port: '1' }, { id: 'x', name: 'PC perdu', kind: 'pc', ip: '2.0.0.50' }],
      consoles: [{ id: 'k', name: 'Console principale', model: 'ma3light', device: 'MA3' }] };
    d.fixtures.forEach(f => { if (f.position === 'P1 Lointain') f.dmxLine = 'DMX A'; });
  }); await openCfg(page);
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=elec]'); await expect(page.locator('#view .syn svg')).toHaveCount(1);
  await page.click('#view [data-sv=net]');
  const svg = page.locator('#view .nsyn svg');
  for (const txt of ['SW1', 'Node 1', 'MA3', 'DMX A', 'DMX B', 'P1 Lointain', 'port 4', 'sortie 2', '6 projecteur(s)', 'PC perdu']) await expect(svg).toContainText(txt);
  await expect(svg.locator('.box.loose')).toHaveCount(1);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-gosyn=net]');
  await expect(page.locator('#view [data-sv=net]')).toHaveClass(/on/);
});

test('merger DMX : deux entrées, une sortie, dans le tableau et le synoptique', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [],
      devices: [{ id: 'c1', name: 'MA3', kind: 'console' }, { id: 'c2', name: 'Avo', kind: 'console' }, { id: 'm', name: 'Merger 1', kind: 'merger', merge: 'ltp' }],
      dmxLines: [{ id: 'a', name: 'IN A', src: 'MA3', port: 1, universe: 1, dest: 'Merger 1' }, { id: 'b', name: 'IN B', src: 'Avo', port: 1, universe: 1, dest: 'Merger 1' },
        { id: 'o', name: 'OUT', src: 'Merger 1', port: 1, universe: 1, dest: 'P1 Lointain' }] };
  }); await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=dmx]');
  await expect(page.locator('#view select[data-f=dest]').first()).toHaveValue('Merger 1');
  await page.click('#view [data-nv=net]');
  await page.click('#view [data-devtog=m]');
  await expect(page.locator('#view select[data-f=merge]')).toHaveValue('ltp');
  // les deux entrées du merger, numérotées à l'ouverture
  expect(await page.evaluate(() => state.d.lieu.dmxLines.map(l => l.destPort ?? null))).toEqual([1, 2, null]);
  await page.click('#tabs button[data-v=syno]'); await page.click('#view [data-sv=net]');
  const svg = page.locator('#view .nsyn svg');
  for (const txt of ['Merger 1', 'fusion LTP', 'IN A', 'IN B', 'OUT', 'entrée 2', 'P1 Lointain']) await expect(svg).toContainText(txt);
  // les lignes DMX sont des traits, pas des boîtes : 2 consoles, le merger et la position d'arrivée
  await expect(svg.locator('.box:not(.lg)')).toHaveCount(4);
  // renommer le merger suit dans les lignes
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=net]');
  const nm = page.locator('#view input[data-o=devices][data-f=name]').nth(2); await nm.fill('Merger régie'); await nm.press('Enter');
  expect(await page.evaluate(() => state.d.lieu.dmxLines.map(l => l.dest + '|' + l.src).join(' '))).toBe('Merger régie|MA3 Merger régie|Avo P1 Lointain|Merger régie');
});

test('plan : échelle choisie, ajustée à la page avec règles, rotation', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const cart = () => page.locator('#planPages svg').first().textContent();
  await page.selectOption('[data-pl=scaleSel]', '20');
  expect(await cart()).toContain('Échelle 1:20');
  expect(await cart()).toContain('dépasse');
  await page.selectOption('[data-pl=scaleSel]', 'fit');
  expect(await cart()).toMatch(/Ajusté à la page \(≈ 1:\d+\)/);
  // règles graduées (des nombres le long du cadre)
  expect(await page.locator('#planPages svg text[font-size="2"]').count()).toBeGreaterThan(5);
  // un quart de tour : la perche du lointain (horizontale) devient verticale
  const span = async () => page.evaluate(() => { const els = state.d.fixtures.filter(f => f.position === 'P1 Lointain').map(f => document.querySelector(`#planPages .pfx[data-k="f:${f.uid}"]`).getBBox()); const xs = els.map(b => b.x), ys = els.map(b => b.y); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; });
  const [w0, h0] = await span(); expect(w0).toBeGreaterThan(h0);
  await page.selectOption('[data-pl=rot]', '90');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
  const [w1, h1] = await span(); expect(h1).toBeGreaterThan(w1);
  await page.uncheck('[data-pl=rulers]');
  expect(await page.locator('#planPages svg text[font-size="2"]').count()).toBe(0);
});

test('plan : page en portrait, légende en bandeau', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.selectOption('[data-pl=orient]', 'portrait');
  await expect(page.locator('#planPages svg').first()).toHaveAttribute('viewBox', '0 0 297 420');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
  expect(await page.locator('#pagesize').textContent()).toContain('A3 portrait');
});

test('plan : éditeur de légende (masquer, renommer, ordre, entrée libre, notes)', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.click('#plLegEdit');
  const dlg = page.locator('#legDlg');
  await expect(dlg).toBeVisible();
  const sheet = page.locator('#planPages svg').first();
  // renommer le PC, masquer le PAR LED, monter la lyre en tête
  const row = name => dlg.locator('tr', { has: page.locator(`input[placeholder="${name}"]`) });
  await row('PC 1kW').locator('input[data-lg=name]').fill('PC 1 kW Juliat'); await row('PC 1kW').locator('input[data-lg=name]').press('Tab');
  await expect(sheet).toContainText('PC 1 kW Juliat');
  await row('PAR LED Test').locator('input[data-lg=show]').uncheck();
  await expect(sheet.locator('text', { hasText: /^PAR LED Test$/ })).toHaveCount(0);
  await dlg.locator('input[data-lg=title]').fill('Matériel'); await dlg.locator('input[data-lg=title]').press('Tab');
  await expect(sheet).toContainText('Matériel');
  await dlg.locator('#lgAdd').click();
  await dlg.locator('input[data-lgx=text]').fill('Câble DMX 5 broches'); await dlg.locator('input[data-lgx=text]').press('Tab');
  await expect(sheet).toContainText('Câble DMX 5 broches');
  await dlg.locator('textarea[data-lg=notes]').fill('Gélatines Lee\nFocus le 12'); await dlg.locator('textarea[data-lg=notes]').press('Tab');
  await expect(sheet).toContainText('Focus le 12');
  // ordre : la première entrée descend
  const first = await dlg.locator('tbody').first().locator('tr').first().locator('input[data-lg=name]').getAttribute('placeholder');
  await dlg.locator('tbody').first().locator('tr').first().locator('[data-lgmove="1"]').click();
  await expect(dlg.locator('tbody').first().locator('tr').nth(1).locator('input[data-lg=name]')).toHaveAttribute('placeholder', first);
  await dlg.locator('#lgClose').click();
  // gardé avec le dossier
  expect(await page.evaluate(() => [state.d.planLegend.title, state.d.planLegend.hide.length, state.d.planLegend.extra.length])).toEqual(['Matériel', 1, 1]);
});

test('légende : mode et nombre de canaux des types', async ({ page }) => {
  await loadSynthetic(page, d => { d.types['Test@Lyre'].modes = { Std: 20, Basic: 12 }; d.fixtures[0].mode = 'Basic'; d.fixtures[0].nch = 12; }); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const sheet = page.locator('#planPages svg').first();
  await expect(sheet.locator('text[font-size="2.1"]')).toHaveCount(0);
  await page.click('#plLegEdit');
  await page.check('#legDlg input[data-lg=showMode]');
  await expect(sheet.locator('text[font-size="2.1"]', { hasText: 'Std (5) / Basic (1)' })).toHaveCount(1);
  await page.check('#legDlg input[data-lg=showCh]');
  await expect(sheet.locator('text[font-size="2.1"]', { hasText: 'Std · 20 can. (5) / Basic · 12 can. (1)' })).toHaveCount(1);
  await expect(sheet.locator('text[font-size="2.1"]', { hasText: '8ch · 8 can.' })).toHaveCount(1);
  await page.uncheck('#legDlg input[data-lg=showMode]');
  await expect(sheet.locator('text[font-size="2.1"]', { hasText: /^1 can\.$/ })).toHaveCount(1);
});

test('étiquettes du plan : rotation par 45°, jamais perdues hors du cadre', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const lab = () => page.locator(`#planPages .plab[data-u="u-1"]`);
  await lab().click({ button: 'right' });
  await expect(lab()).toHaveAttribute('transform', /rotate\(45\)/);
  await lab().click({ button: 'right' });
  await expect(lab()).toHaveAttribute('transform', /rotate\(90\)/);
  await lab().click({ button: 'right', modifiers: ['Shift'] });
  await expect(lab()).toHaveAttribute('transform', /rotate\(45\)/);
  // glissée loin hors de la feuille : elle revient dans le cadre et reste attrapable
  const b = await lab().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x - 3000, b.y - 3000, { steps: 4 }); await page.mouse.up();
  await expect(lab()).toHaveAttribute('transform', /rotate\(45\)/);
  const inside = await page.evaluate(() => { const g = document.querySelector('#planPages .plab[data-u="u-1"]'), r = g.getBoundingClientRect(), s = g.ownerSVGElement.getBoundingClientRect(); return r.left >= s.left && r.top >= s.top; });
  expect(inside).toBe(true);
  await lab().click({ button: 'right' });
  await expect(lab()).toHaveAttribute('transform', /rotate\(90\)/);
  // rotation de toutes les étiquettes
  await page.selectOption('[data-pl=labRot]', '90');
  await expect(page.locator('#planPages .plab[data-u="u-2"]')).toHaveAttribute('transform', /rotate\(90\)/);
});

test('vues du plan : vues de départ, vues personnalisées enregistrées au fil des modifications, choix dans le dossier', async ({ page }) => {
  page.removeAllListeners('dialog');
  let answer = 'Face régie'; page.on('dialog', d => d.type() === 'prompt' ? d.accept(answer) : d.accept());
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.click('#view [data-pvbase=front]');
  await expect(page.locator('#view [data-pvbase=front]')).toHaveClass(/on/);
  await page.click('#view [data-pvnew]');
  await expect(page.locator('#view .pvchip.mine.on')).toHaveText('Face régie');
  // modifications gardées dans la vue sans bouton « mettre à jour »
  await page.selectOption('[data-pl=rot]', '90');
  await page.locator('#planPages .plab[data-u="u-1"]').click({ button: 'right' });
  const v = () => page.evaluate(() => { const v = state.d.views.find(x => x.name === 'Face régie'); return [v.settings.view, v.settings.rot, (v.labs['u-1'] || [])[2]]; });
  await expect.poll(v).toEqual(['front', 90, 45]);
  // retour à une vue de départ : rien n'est changé dans la vue personnalisée
  await page.click('#view [data-pvbase=top]');
  await page.selectOption('[data-pl=rot]', '180');
  await expect.poll(v).toEqual(['front', 90, 45]);
  // une deuxième vue, puis le choix dans le dossier complet
  answer = 'Dessus perso';
  await page.click('#view [data-pvnew]');
  await page.click('#view [data-pvsel]:has-text("Face régie")');
  await page.uncheck('#view [data-pvdos]');
  await page.click('#tabs button[data-v=dossier]');
  const toc = await page.locator('#dosPages').textContent();
  expect(toc).toContain('Dessus perso'); expect(toc).not.toContain('Face régie');
  await page.check('#view [data-dosv]:near(:text("Face régie"))');
  await expect(page.locator('#dosPages')).toContainText('Face régie');
});

test('plan : zone à afficher, tracée à la souris puis réglée au décimètre', async ({ page }) => {
  await loadSynthetic(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await planStable(page);
  await page.click('#plZoneDraw');
  // tracer autour de la perche du lointain seulement (projecteurs 101 à 106)
  const box = async uid => page.locator(`#planPages .pfx[data-k="f:${uid}"]`).boundingBox();
  const a = await box('u-1'), b = await box('u-6');
  await page.mouse.move(a.x - 15, a.y - 25); await page.mouse.down();
  await page.mouse.move(b.x + b.width + 15, b.y + b.height + 25, { steps: 5 }); await page.mouse.up();
  await expect(page.locator('#view .plzone')).toBeVisible();
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(6);
  const z = await page.evaluate(() => state.plan.zone);
  expect(z.x0).toBeLessThan(-2.5); expect(z.x1).toBeGreaterThan(2.5); expect(z.y0).toBeGreaterThan(3); expect(z.y1).toBeLessThan(7);
  // réglage précis : la zone descend jusqu'à la face (y = -5)
  await page.fill('#view [data-zone=x0]', '-5'); await page.locator('#view [data-zone=x0]').press('Enter');
  await page.fill('#view [data-zone=x1]', '5'); await page.locator('#view [data-zone=x1]').press('Enter');
  await page.fill('#view [data-zone=y0]', '-5'); await page.locator('#view [data-zone=y0]').press('Enter');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(20);   // lointain, milieu et face ; pas le sol (y = 6)
  await page.fill('#view [data-zone=w]', '2'); await page.locator('#view [data-zone=w]').press('Enter');
  expect(await page.evaluate(() => Math.round((state.plan.zone.x1 - state.plan.zone.x0) * 10) / 10)).toBe(2);
  await page.click('#plZoneClear');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
  // avec le plan tourné, la zone tracée reste juste
  await page.selectOption('[data-pl=rot]', '90');
  await page.click('#plZoneDraw');
  const a2 = await box('u-1'), b2 = await box('u-6');
  await page.mouse.move(Math.min(a2.x, b2.x) - 25, Math.min(a2.y, b2.y) - 15); await page.mouse.down();
  await page.mouse.move(Math.max(a2.x, b2.x) + 25, Math.max(a2.y, b2.y) + 25, { steps: 5 }); await page.mouse.up();
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(6);
});

test('plan : choisir une vue de départ remet tout à zéro', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.selectOption('[data-pl=rot]', '90');
  await page.selectOption('[data-pl=orient]', 'portrait');
  await page.selectOption('[data-pl=color]', 'layer');
  await page.selectOption('[data-pl=scaleSel]', 'fit');
  await page.uncheck('[data-pl=grid]');
  await page.evaluate(() => { state.plan.zone = { x0: -1, x1: 1, y0: 4, y1: 6 }; planHide().pos.push('P2 Milieu'); renderPlanView(); });
  await page.locator('#planPages .plab:not(.ptag)').first().click({ button: 'right' });
  await page.click('#view [data-pvbase=front]');
  const P = await page.evaluate(() => ({ ...state.plan, hide: planHide(), labs: (state.d.planLab2 || {})[planLabKey()] || {} }));
  expect([P.view, P.rot, P.orient, P.color, P.fit, P.grid, P.zone, P.hide.pos.length, Object.keys(P.labs).length]).toEqual(['front', 0, 'landscape', 'type', 'scale', true, null, 0, 0]);
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
});

test('plan : zone qui tient juste au cadre, pas d’alerte ; projecteurs en tête du panneau', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const grps = await page.locator('.cfg[data-cfg="plan:fix"] .grp').allTextContents();
  expect(grps[0]).toContain('Projecteurs par type');
  // A3 paysage, 1:50 : le cadre utile fait environ 324 × 261 mm, soit 16,2 × 13 m
  await page.evaluate(() => { Object.assign(state.plan, { zone: { x0: -8, x1: 8, y0: -6, y1: 6.9 }, fit: 'scale', scale: 50 }); renderPlanView(); });
  expect(await page.locator('#planPages svg').first().textContent()).not.toContain('dépasse');
  await page.evaluate(() => { state.plan.zone = { x0: -9, x1: 9, y0: -6, y1: 8 }; renderPlanView(); });
  expect(await page.locator('#planPages svg').first().textContent()).toContain('la zone dépasse du cadre à cette échelle (tient au 1:75)');
});

test('plan : projecteurs superposés, étiquettes en colonnes par type, sans chevauchement', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.click('#view [data-pvbase=front]');   // de face, le lointain et le milieu (même hauteur) se cachent l'un l'autre
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#planPages .plab:not(.ptag)')].map(g => { const r = g.getBoundingClientRect(); return [g.dataset.u, r.left, r.top, r.right, r.bottom]; }));
  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1 && Math.min(a[4], b[4]) - Math.max(a[2], b[2]) > 1) overlaps++; }
  expect(overlaps).toBe(0);
  // 101 (lyre) et 202 (PC) sont au même endroit vus de face : deux colonnes côte à côte
  const by = Object.fromEntries(boxes.map(b => [b[0], b]));
  const lyre = by['u-1'], pc = by['u-8'];
  expect(Math.abs(lyre[1] - pc[1])).toBeGreaterThan(5);
});

test('plan : colonnes d’étiquettes au-dessus des projecteurs superposés (vue de côté)', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await page.click('#view [data-pvbase=cour]');   // de côté, chaque perche se réduit à une pile
  const r = await page.evaluate(() => {
    const out = [];
    for (const pos of ['P1 Lointain', 'P2 Milieu', 'P3 Face']) {
      const fs = state.d.fixtures.filter(f => f.position === pos);
      const sym = fs.map(f => document.querySelector(`#planPages .pfx[data-k="f:${f.uid}"]`).getBoundingClientRect());
      const lab = fs.map(f => document.querySelector(`#planPages .plab[data-u="${f.uid}"]`).getBoundingClientRect());
      const sx = sym[0].left + sym[0].width / 2, top = Math.min(...sym.map(b => b.top));
      out.push({ pos, dx: Math.max(...lab.map(b => Math.abs(b.left + b.width / 2 - sx))), above: lab.every(b => b.bottom <= top + 1), w: lab[0].width });
    }
    return out;
  });
  for (const o of r) { expect(o.above, o.pos).toBe(true); expect(o.dx, o.pos).toBeLessThan(o.w * 2.5); }
});

test('plan : aucune étiquette ne chevauche une autre étiquette ni un projecteur, dans les six vues', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  for (const v of ['top', 'bottom', 'front', 'back', 'jardin', 'cour']) {
    await page.click(`#view [data-pvbase=${v}]`);
    const st = await page.evaluate(() => {
      const L = [...document.querySelectorAll('#planPages .plab rect')].map(r => r.getBoundingClientRect()), S = [...document.querySelectorAll('#planPages .pfx')].map(r => r.getBoundingClientRect());
      const ov = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5;
      let n = 0; for (let i = 0; i < L.length; i++) { for (let j = i + 1; j < L.length; j++) if (ov(L[i], L[j])) n++; for (const s of S) if (ov(L[i], s)) n++; } return n;
    });
    expect(st, v).toBe(0);
  }
});

test('plan : masquer ou afficher des machines, par type ou une à une', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  const grps = await page.locator('.cfg[data-cfg="plan:fix"] .grp').allTextContents();
  expect(grps[0]).toContain('Projecteurs par type');
  await page.uncheck('.cfg [data-plh=type][data-k="Test@PC"]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(16);
  await page.check('.cfg [data-plh=type][data-k="Test@PC"]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
  // une machine seule : déplier le type et décocher 101
  await page.locator('.cfg details.ly', { has: page.locator('[data-k="Test@Lyre"]') }).locator('summary .tw').click();
  await page.locator('.cfg details.ly', { has: page.locator('[data-k="Test@Lyre"]') }).locator('[data-plfx="u-1"]').uncheck();
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(23);
  await expect(page.locator('.cfg details.ly', { has: page.locator('[data-k="Test@Lyre"]') }).locator('summary small')).toHaveText('5/6');
  await page.click('.cfg [data-plall=types]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
});

test('3D : masquer ou afficher des machines par type ou une à une, projecteurs en tête', async ({ page }) => {
  test.setTimeout(90_000);
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=v3d]');
  await expect(page.locator('#v3 canvas')).toBeVisible({ timeout: 45000 });
  const grps = await page.locator('.cfg[data-cfg="3d:elems"] .grp').allTextContents();
  expect(grps[0]).toContain('Projecteurs par type');
  const shown = () => page.evaluate(() => V3.items.filter(it => it.f && it.o.visible).length);
  await page.uncheck('#view [data-v3h=type][data-k="Test@PC"]');
  await expect.poll(shown).toBe(16);
  await page.check('#view [data-v3h=type][data-k="Test@PC"]');
  await page.locator('#view details.ly', { has: page.locator('[data-k="Test@Lyre"]') }).locator('summary .tw').click();
  await page.locator('#view details.ly', { has: page.locator('[data-k="Test@Lyre"]') }).locator('[data-v3fx="u-1"]').uncheck();
  await expect.poll(shown).toBe(23);
  await page.click('#view [data-v3all=types]');
  await expect.poll(shown).toBe(24);
  await expect(page.locator('#view [data-v3fx="u-1"]').first()).toBeChecked();
});

test('projecteurs par position : machine par machine, plan et 3D', async ({ page }) => {
  test.setTimeout(90_000);
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  await planStable(page);
  const posRow = sel => page.locator(`${sel} details.ly`, { has: page.locator('[data-k="P2 Milieu"]') });
  await posRow('.cfg').locator('summary .tw').click();
  await posRow('.cfg').locator('[data-plfx="u-7"]').uncheck();
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(23);
  await expect(posRow('.cfg').locator('summary small')).toHaveText('7/8');
  // même machine décochée dans la liste par type
  await expect(page.locator('.cfg [data-plfx="u-7"]').first()).not.toBeChecked();
  await page.click('.cfg [data-plall=pos]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24);
  await page.click('#tabs button[data-v=v3d]');
  await expect(page.locator('#v3 canvas')).toBeVisible({ timeout: 45000 });
  await posRow('#view .cfg[data-cfg="3d:elems"]').locator('summary .tw').click();
  await posRow('#view .cfg[data-cfg="3d:elems"]').locator('[data-v3fx="u-7"]').uncheck();
  await expect.poll(() => page.evaluate(() => V3.items.filter(it => it.f && it.o.visible).length)).toBe(23);
  await expect(page.locator('#view [data-v3fx="u-7"]').first()).not.toBeChecked();
});

test('plan : déplacer le nom d’un point d’accroche', async ({ page }) => {
  await loadSynthetic(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab')).toHaveCount(27, { timeout: 15000 });   // 24 projecteurs + 3 perches
  const tag = page.locator('#planPages .ptag[data-u="p:P2 Milieu"]');
  // le plan peut encore se redessiner juste après l'ouverture (formes GDTF) : on refait le geste tant qu'il n'a pas pris
  await expect(async () => {
    await page.evaluate(() => { const L = (state.d.planLab2 || {})[planLabKey()]; if (L) delete L['p:P2 Milieu']; replan(); });
    const b = await tag.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 40, { steps: 5 }); await page.mouse.up();
    const b2 = await tag.boundingBox();
    expect(b2.x - b.x).toBeGreaterThan(40); expect(b2.y - b.y).toBeGreaterThan(25);
  }).toPass({ timeout: 15000 });
  expect(await page.evaluate(() => !!state.d.planLab2[planLabKey()]['p:P2 Milieu'])).toBe(true);
  await tag.click({ button: 'right' });
  await expect(tag).toHaveAttribute('transform', /rotate\(45\)/);
  await page.click('#view details[data-cfg="plan:labs"] > summary');
  await page.click('#plLabReset');
  await expect(tag).not.toHaveAttribute('transform', /rotate/);
});

test('plan : étiquettes tournées à 45°, le trait de rappel touche toujours le cadre', async ({ page }) => {
  await loadSynthetic(page); await openCfg(page);
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#planPages .plab:not(.ptag)')).toHaveCount(24, { timeout: 15000 });
  for (const v of ['front', 'cour']) {
    await page.click(`#view [data-pvbase=${v}]`);
    await page.evaluate(() => { state.plan.labRot = 45; replan(); });
    const r = await page.evaluate(() => {
      const svg = document.querySelector('#planPages svg'), labs = [...svg.querySelectorAll('.plab:not(.ptag)')];
      const lines = [...svg.querySelectorAll('line[stroke-width=".12"]')];
      return { n: lines.length, bad: lines.filter(l => {
        const p = svg.createSVGPoint(); p.x = +l.getAttribute('x2'); p.y = +l.getAttribute('y2');
        return !labs.some(g => {
          const q = p.matrixTransform(g.getCTM().inverse().multiply(svg.getCTM())), rc = g.querySelector('rect');
          const x0 = +rc.getAttribute('x'), y0 = +rc.getAttribute('y'), w = +rc.getAttribute('width'), h = +rc.getAttribute('height');
          return q.x >= x0 - .05 && q.x <= x0 + w + .05 && q.y >= y0 - .05 && q.y <= y0 + h + .05;
        });
      }).length };
    });
    expect(r.n, v).toBeGreaterThan(0);
    expect(r.bad, v).toBe(0);
  }
});

test('modèles d’appareils : ports des switches et des nodes vérifiés', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [],
      devices: [{ id: 's', name: 'SW1', kind: 'switch' }, { id: 'n1', name: 'Node 1', kind: 'node', sw: 'SW1', port: '3', poe: true }, { id: 'n2', name: 'Node 2', kind: 'node', sw: 'SW1', port: '12' }],
      dmxLines: [{ id: 'a', name: 'DMX A', src: 'Node 1', port: 1, universe: 1 }, { id: 'b', name: 'DMX B', src: 'Node 1', port: 5, universe: 2 }] };
  }); await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=models]');
  await expect(page.locator('#view')).toContainText('Aucun modèle');
  // deux modèles : un switch 8 ports dont 2 PoE, un node 4 sorties
  await page.click('#addModel'); await page.click('#addModel');
  const cell = (i, f) => page.locator(`#view input[data-o=models][data-f=${f}]`).nth(i);
  await cell(0, 'name').fill('GigaCore 10'); await cell(0, 'name').press('Enter');
  await cell(0, 'eth').fill('8'); await cell(0, 'eth').press('Enter');
  await cell(0, 'poe').fill('2'); await cell(0, 'poe').press('Enter');
  await cell(0, 'sfp').fill('2'); await cell(0, 'sfp').press('Enter');
  await page.locator('#view select[data-o=models][data-f=kind]').nth(1).selectOption('node');
  await cell(1, 'name').fill('Node 4'); await cell(1, 'name').press('Enter');
  await cell(1, 'dmxOut').fill('4'); await cell(1, 'dmxOut').press('Enter');
  expect(await page.evaluate(() => state.d.lieu.models.map(m => [m.name, m.kind, m.eth, m.poe, m.sfp, m.dmxOut]))).toEqual([['GigaCore 10', 'switch', 8, 2, 2, null], ['Node 4', 'node', 8, null, null, 4]]);
  // rattacher les appareils
  await page.click('#view [data-nv=net]');
  const model = i => page.locator('#view select[data-o=devices][data-f=model]').nth(i);
  await model(0).selectOption('GigaCore 10'); await model(1).selectOption('Node 4');
  const iss = await page.evaluate(() => { const I = netIssues(); return Object.fromEntries(state.d.lieu.devices.map(d => [d.id, I.get(d.id) || []])); });
  expect(iss).toEqual({ s: ['portOver'], n1: ['poeNo', 'portOver'], n2: ['portOver'] });      // port 3 sans PoE ; port 12 > 8 + 2 ; sortie DMX 5 sur un node à 4 sorties
  await expect(page.locator('#view .pmdev')).toHaveCount(3);
  const blk = n => page.locator('#view .pmdev').filter({ has: page.locator('.pmh b', { hasText: new RegExp('^' + n + '$') }) }), sw = blk('SW1'), nd = blk('Node 1');
  await expect(sw.locator('.pm')).toHaveCount(11);   // 10 ports, puis le 12, en trop
  await expect(sw.locator('.pm.bad')).toHaveCount(2);  // port 3 sans PoE, port 12 inexistant
  await expect(nd.locator('.pm.dmx')).toHaveCount(5); await expect(nd.locator('.pm.dmx.bad')).toHaveCount(1);
  // sortie DMX 5 sur un node à 4 sorties
  await page.click('#view [data-nv=dmx]');
  await expect(page.locator('#view .lktab tr.bad')).toHaveCount(3);      // deux câbles Ethernet et la ligne DMX B
  await expect(page.locator('#view .lktab')).toContainText('port inexistant sur cet appareil');
  // renommer le modèle suit dans les appareils, et le lieu l'emporte
  await page.click('#view [data-nv=models]');
  await cell(1, 'name').fill('LumiNode 4'); await cell(1, 'name').press('Enter');
  expect(await page.evaluate(() => state.d.lieu.devices.find(d => d.id === 'n1').model)).toBe('LumiNode 4');
  await expect(page.locator('#view tbody tr').nth(1).locator('td.num')).toHaveText('1');
});

test('les consoles figurent dans les appareils du réseau', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], dmxLines: [], devices: [{ id: 'v', name: 'grandMA3 régie', kind: 'console', ip: '2.0.0.100' }],
      consoles: [{ id: 'c1', name: 'grandMA3 régie' }, { id: 'c2', name: 'onPC backup' }] };
  }); await openCfg(page);
  // la première retrouve son appareil, la seconde en reçoit un
  expect(await page.evaluate(() => state.d.lieu.devices.map(v => `${v.name}:${v.kind}`))).toEqual(['grandMA3 régie:console', 'onPC backup:console']);
  expect(await page.evaluate(() => state.d.lieu.consoles.map(c => c.device))).toEqual(['grandMA3 régie', 'onPC backup']);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=console]');
  await page.click('#addConsole');
  const nm = page.locator('#view input[data-o=consoles][data-f=name]').nth(2);
  await nm.fill('Pupitre plateau'); await nm.press('Enter');
  await page.click('#view [data-nv=net]');
  const names = page.locator('#view input[data-o=devices][data-f=name]');
  await expect(names).toHaveCount(3);
  await expect(names.nth(2)).toHaveValue('Pupitre plateau');
  await expect(page.locator('#view [data-deldev]')).toHaveCount(0);    // se suppriment avec leur console
  // pas de modèle d'appareil pour une console : il se choisit dans l'onglet Console
  await expect(page.locator('#view select[data-o=devices][data-f=model]')).toHaveCount(0);
  await page.locator('#view .dvtab button[data-nv=console]').first().click();
  await expect(page.locator('#view [data-nv=console]')).toHaveClass(/on/);
  await page.click('#view [data-nv=models]'); await page.click('#addModel');
  await expect(page.locator('#view select[data-o=models][data-f=kind] option[value=console]')).toHaveCount(0);
  await page.click('#view [data-nv=net]');
  await page.click('#view [data-nv=console]');
  await page.locator('#view [data-delcon]').nth(2).click();
  await page.click('#view [data-nv=net]');
  await expect(names).toHaveCount(2);
});

test('appareils : ports réglés dans la fiche, univers des sorties de console et de splitter', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], netLinks: [{ id: 'l1', kind: 'eth', a: 'SW régie', ap: 5, b: 'Node 1', bp: 1 }],
      models: [{ id: 'm', name: 'Switch 8', kind: 'switch', eth: 6, sfp: 2, poe: 4, managed: true }],
      consoles: [{ id: 'k', name: 'MA3', device: 'MA3' }],
      devices: [{ id: 'c', name: 'MA3', kind: 'console' }, { id: 'sr', name: 'SW régie', kind: 'switch', model: 'Switch 8' }, { id: 'n', name: 'Node 1', kind: 'node', poe: true }, { id: 'sp', name: 'Split', kind: 'splitter', ports: { in: 1, out: 4 } }],
      dmxLines: [{ id: 'a', name: 'DMX A', src: 'MA3', port: 2, universe: null, dest: 'Split', destPort: 1 }, { id: 'b', name: 'DMX B', src: 'Split', port: 1, dest: 'P1 Lointain' }, { id: 'c2', name: 'DMX C', src: 'Split', port: 3, dest: 'P2 Milieu' }] };
  }); await openCfg(page);
  // console : nombres de ports et univers de chaque sortie, dans l'onglet Console
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=console]');
  const cf = f => page.locator(`#view input[data-o=consoles][data-f=${f}]`);
  await cf('ethPorts').fill('2'); await cf('ethPorts').press('Tab');
  await cf('dmxIn').fill('1'); await cf('dmxIn').press('Tab');
  await cf('dmxPorts').fill('4'); await cf('dmxPorts').press('Tab');
  await page.locator('#view input[data-puniv=o2][data-id=c]').fill('7'); await page.locator('#view input[data-puniv=o2][data-id=c]').press('Tab');
  // la ligne qui part de la sortie 2, et celles qui sortent du splitter, prennent l'univers 7
  expect(await page.evaluate(() => state.d.lieu.dmxLines.map(l => `${l.name}:${l.universe}`))).toEqual(['DMX A:7', 'DMX B:7', 'DMX C:7']);
  // une sortie de splitter réglée à part
  await page.click('#view [data-nv=net]');
  await page.click('#view [data-devtog=sp]');
  await expect(page.locator('#view input[data-puniv=o1][data-id=sp]')).toHaveAttribute('placeholder', '7');
  await page.locator('#view input[data-puniv=o3][data-id=sp]').fill('8'); await page.locator('#view input[data-puniv=o3][data-id=sp]').press('Tab');
  expect(await page.evaluate(() => state.d.lieu.dmxLines.map(l => `${l.name}:${l.universe}`))).toEqual(['DMX A:7', 'DMX B:7', 'DMX C:8']);
  // fiche de la console : nombres de ports repris de l'onglet Console, pas de réglage ici
  await page.click('#view [data-devtog=c]');
  await expect(page.locator('#view input[data-dport][data-id=c]')).toHaveCount(0);
  await expect(page.locator('#view tr.devsheet .ptab').first().locator('tbody tr')).toHaveCount(7);   // 2 Ethernet, 1 entrée, 4 sorties
  // switch : pas de branchement dans la fiche, mais nom et VLAN des ports ; le câble s'y lit
  await page.click('#view [data-devtog=sr]');
  await expect(page.locator('#view select[data-pconn]')).toHaveCount(0);
  await page.locator('#view input[data-pvlan=e5][data-id=sr]').fill('10'); await page.locator('#view input[data-pvlan=e5][data-id=sr]').press('Tab');
  await page.locator('#view input[data-pname=e7][data-id=sr]').fill('Uplink scène'); await page.locator('#view input[data-pname=e7][data-id=sr]').press('Tab');
  expect(await page.evaluate(() => { const v = state.d.lieu.devices.find(x => x.id === 'sr'); return [v.portVlan, v.portNames]; })).toEqual([{ e5: 10 }, { e7: 'Uplink scène' }]);
  const swRows = page.locator('#view tr.devsheet', { has: page.locator('[data-pvlan][data-id=sr]') }).locator('.ptab tbody tr');
  await expect(swRows.nth(4)).toContainText('Node 1 · port 1');
  expect(await page.evaluate(() => netIssues().get('n') || [])).toEqual(['poeNo']);    // port 5 sans PoE (4 ports PoE)
  // dans Liaisons, changer l'univers d'une ligne règle aussi la sortie de la console
  await page.click('#view [data-nv=dmx]');
  const u = page.locator('#view input[data-o=dmxLines][data-f=universe][data-id=a]');
  await u.fill('9'); await u.press('Tab');
  expect(await page.evaluate(() => [state.d.lieu.devices[0].portUniv, state.d.lieu.dmxLines.map(l => l.universe)])).toEqual([{ o2: 9 }, [9, 9, 8]]);
});

test('tableaux : tri par colonne et filtre des lignes, dans toutes les vues', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], netLinks: [{ id: 'k1', kind: 'eth', a: 'SW1', ap: 2, b: 'Node B', bp: 1 }, { id: 'k2', kind: 'eth', a: 'SW1', ap: 1, b: 'Node A', bp: 1 }],
      dmxLines: [{ id: 'x1', name: 'DMX 2', src: 'Node A', port: 1, universe: 2 }, { id: 'x2', name: 'DMX 10', src: 'Node A', port: 2, universe: 1 }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch' }, { id: 'a', name: 'Node A', kind: 'node' }, { id: 'b', name: 'Node B', kind: 'node' }] };
  }); await openCfg(page);
  // accroches : le filtre ne garde que les lignes qui contiennent tous les mots, le total reste
  await page.click('#tabs button[data-v=rigging]');
  const rg = page.locator('#view table.grid').first(), rows = rg.locator('tbody tr:not([hidden])');
  await expect(rows).toHaveCount(5);                     // 4 points + total
  await page.locator('#view .tfq').first().fill('lointain');
  await expect(rows).toHaveCount(2); await expect(rows.last()).toHaveClass(/ttot/);
  await expect(page.locator('#view .tfn').first()).toHaveText('1 ligne(s) sur 4');
  await page.locator('#view .tfreset').first().click();
  await expect(rows).toHaveCount(5);
  // DMX et réseau : appareils triés par nom décroissant, la fiche ouverte suit sa ligne
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=net]');
  await page.click('#view [data-devtog=a]');
  const th = page.locator('#view .dvtab th.tsort', { hasText: 'Appareil' });
  await th.click(); await th.click();
  await expect(th).toHaveClass(/desc/);
  const names = () => page.evaluate(() => [...document.querySelectorAll('#view .dvtab > tbody > tr')].map(r => r.classList.contains('devsheet') ? '[fiche]' : r.querySelector('input[data-f=name]').value));
  expect(await names()).toEqual(['SW1', 'Node B', 'Node A', '[fiche]']);
  // le tri tient après une modification (le tableau est redessiné)
  await page.locator('#view input[data-o=devices][data-f=name][data-id=b]').fill('Node Z'); await page.locator('#view input[data-o=devices][data-f=name][data-id=b]').press('Tab');
  await expect.poll(names).toEqual(['SW1', 'Node Z', 'Node A', '[fiche]']);
  await th.click(); await expect(th).not.toHaveClass(/asc|desc/);
  // liaisons : câbles et lignes DMX triés chacun dans leur groupe (ordre naturel : DMX 2 avant DMX 10)
  await page.click('#view [data-nv=dmx]');
  await page.locator('#view .lktab th.tsort', { hasText: 'Repère' }).click();
  const refs = await page.evaluate(() => [...document.querySelectorAll('#view .lktab tbody tr')].map(r => r.classList.contains('lksep') ? '|' : r.querySelector('input[data-f=name]').value || r.querySelector('select[data-f=a]').value));
  expect(refs.slice(2)).toEqual(['|', 'DMX 2', 'DMX 10']);
  await page.locator('#view .lktab th.tsort', { hasText: 'Univers' }).click();
  expect(await page.evaluate(() => [...document.querySelectorAll('#view .lktab tbody tr')].filter(r => r.querySelector('[data-o=dmxLines]')).map(r => r.querySelector('input[data-f=name]').value))).toEqual(['DMX 10', 'DMX 2']);
  // types et inventaire : filtre
  await page.click('#tabs button[data-v=inventory]');
  await page.locator('#view .tfq').first().fill('lyre');
  await expect(page.locator('#view table.grid').first().locator('tbody tr:not([hidden]):not(.ttot)')).toHaveCount(1);
});

test('univers d’une sortie de node : les projecteurs du patch se raccrochent à la ligne', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], netLinks: [],
      devices: [{ id: 'n', name: 'Node 1', kind: 'node', ports: { out: 2 } }],
      dmxLines: [{ id: 'a', name: 'DMX A', src: 'Node 1', port: 1, dest: 'P1 Lointain' }, { id: 'b', name: 'DMX B', src: 'Node 1', port: 2, dest: 'P1 Lointain' }] };
  }); await openCfg(page);
  const u1 = await page.evaluate(() => state.d.fixtures.find(f => f.position === 'P1 Lointain').univ);
  const onLine = () => page.evaluate(() => state.d.fixtures.filter(f => f.position === 'P1 Lointain').map(f => f.dmxLine || '-').join(' '));
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=net]');
  await page.click('#view [data-devtog=n]');
  const port = k => page.locator(`#view input[data-puniv=${k}][data-id=n]`);
  await port('o1').fill(String(u1)); await port('o1').press('Tab');
  expect(await onLine()).toBe('DMX A DMX A DMX A DMX A DMX A DMX A');
  // l'autre sortie prend le même univers : deux lignes possibles, les projecteurs restent où ils sont
  await port('o2').fill(String(u1)); await port('o2').press('Tab');
  expect(await onLine()).toBe('DMX A DMX A DMX A DMX A DMX A DMX A');
  // la sortie 1 change d'univers : les projecteurs passent sur la ligne qui porte encore le leur
  await port('o1').fill(String(u1 + 5)); await port('o1').press('Tab');
  expect(await onLine()).toBe('DMX B DMX B DMX B DMX B DMX B DMX B');
  // dans le patch, un projecteur change d'univers : il quitte la ligne
  await page.click('#tabs button[data-v=fixtures]');
  const cell = page.locator('#view tbody tr').filter({ has: page.locator('input[data-k=fid][value="101"]') }).locator('input[data-k=patch]');
  await cell.fill(`${u1 + 9}.1`); await cell.press('Tab');
  expect(await onLine()).toBe('- DMX B DMX B DMX B DMX B DMX B');
});

test('portrait ou paysage : vues 3D et synoptiques, gardé dans le dossier complet', async ({ page }) => {
  test.setTimeout(90_000);
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [{ id: 'b1', name: 'TD1', supply: 'tri', amps: 63 }], lines: [{ id: 'l1', name: 'G1', board: 'TD1', kind: 'grada', phase: 'L1', amps: 16, dest: 'P2 Milieu' }],
      dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch', ip: '2.0.0.2' }, { id: 'v1', name: 'Node 1', kind: 'node', ip: '2.0.0.10' }], consoles: [] };
  }); await openCfg(page);
  // synoptique réseau en portrait : réglage du dossier, page d'impression en portrait
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  await page.selectOption('#view select[data-synor=net]', 'portrait');
  await expect(page.locator('#view .synwrap.port')).toHaveCount(1);
  expect(await page.evaluate(() => [state.d.lieu.settings.synOrient, $('#pagesize').textContent])).toEqual([{ net: 'portrait' }, expect.stringContaining('A4 portrait')]);
  await page.click('#view [data-sv=elec]');
  await expect(page.locator('#view select[data-synor=elec]')).toHaveValue('landscape');
  // vue 3D en portrait : cadre à la forme de la page, réglage et image gardés dans la vue
  await page.click('#tabs button[data-v=v3d]');
  await expect(page.locator('#v3 canvas')).toBeVisible({ timeout: 45000 });
  page.on('dialog', dlg => dlg.accept('Vue 3D portrait'));
  await page.evaluate(() => { window.prompt = () => 'Vue 3D portrait'; });
  await page.click('#view [data-vnew="3d"]');
  await page.selectOption('#view select[data-v3=orient]', 'portrait');
  await expect(page.locator('#v3.port')).toHaveCount(1);
  const r = await page.locator('#v3').evaluate(el => el.clientHeight / el.clientWidth);
  expect(r).toBeGreaterThan(1.3);
  await expect.poll(() => page.evaluate(() => { const v = state.d.views.find(x => x.name === 'Vue 3D portrait'); return v && v.settings.orient; })).toBe('portrait');
  // dossier complet : page 3D et synoptique réseau en portrait, synoptique électrique en paysage
  await page.evaluate(() => { const v = state.d.views.find(x => x.name === 'Vue 3D portrait'); v.inDossier = true; });
  await page.click('#tabs button[data-v=dossier]');
  await expect(page.locator('#dosPages .v3page.port')).toHaveCount(1);
  await expect(page.locator('#dosPages .dpage.port:has(.nsyn)')).toHaveCount(1);
  await expect(page.locator('#dosPages .dpage:not(.port):has(.syn:not(.nsyn))')).toHaveCount(1);
  const w = await page.locator('#dosPages .v3page.port').evaluate(el => el.getBoundingClientRect().height / el.getBoundingClientRect().width);
  expect(w).toBeCloseTo(297 / 210, 1);
});

test('synoptique réseau : colonnes fixes (consoles, switches, nodes, splitters et mergers)', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [],
      dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }, { id: 'd2', name: 'DMX B', src: 'MA2 secours', port: 1, universe: 2, dest: 'P3 Face' },
        { id: 'd3', name: 'DMX C', src: 'Node 1', port: 2, universe: 3, dest: 'Split 1', destPort: 1 }, { id: 'd4', name: 'DMX D', src: 'Split 1', port: 1, universe: 3, dest: 'P2 Milieu' }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch' }, { id: 's2', name: 'SW2', kind: 'switch' }, { id: 'v1', name: 'Node 1', kind: 'node' }, { id: 'sp', name: 'Split 1', kind: 'splitter' }, { id: 's3', name: 'SW3', kind: 'switch' }, { id: 'v2', name: 'Node 2', kind: 'node' }, { id: 'v3', name: 'Node 3', kind: 'node' },
        { id: 'c', name: 'MA3', kind: 'console' }, { id: 'c2', name: 'MA3 backup', kind: 'console' }, { id: 'c3', name: 'MA2 secours', kind: 'console' }],
      netLinks: [{ id: 'n1', kind: 'eth', a: 'SW1', ap: 1, b: 'SW2', bp: 1 }, { id: 'n2', kind: 'eth', a: 'SW2', ap: 2, b: 'MA3', bp: 1 }, { id: 'n3', kind: 'eth', a: 'SW1', ap: 2, b: 'Node 1', bp: 1 },
        { id: 'n4', kind: 'eth', a: 'SW1', ap: 3, b: 'MA3 backup', bp: 1 }, { id: 'n5', kind: 'eth', a: 'SW2', ap: 5, b: 'SW3', bp: 1 }, { id: 'n6', kind: 'eth', a: 'SW3', ap: 2, b: 'Node 2', bp: 1 },
        { id: 'n7', kind: 'eth', a: 'Node 2', ap: 2, b: 'Node 3', bp: 1 }],
      consoles: [] };
  }); await openCfg(page);
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  const xs = await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#view .nsyn svg g').forEach(g => { const r = g.querySelector('.box'), tx = g.querySelector('text'); if (r && tx) out[tx.textContent] = r.getBBox().x; });
    return out;
  });
  // colonnes fixes : consoles, puis switches (même un switch derrière un switch), nodes, splitters et mergers
  const col = n => Math.round((xs[n] - 18) / 350);
  expect(['MA3', 'MA3 backup', 'MA2 secours', 'SW1', 'SW2', 'SW3', 'Node 1', 'Node 2', 'Node 3', 'Split 1'].map(col)).toEqual([0, 0, 0, 1, 1, 2, 3, 3, 3, 4]);
  await expect(page.locator('#view .nsyn svg')).toContainText('P1 Lointain');
  // une forme par type d'appareil ; noms de ports dans les boîtes, au point de connexion
  for (const k of ['console', 'switch', 'node', 'splitter']) await expect(page.locator(`#view .nsyn .box.k-${k}`).first()).toBeVisible();
  expect(await page.locator('#view .nsyn path.box.k-console').count()).toBe(3);
  const tag = await page.evaluate(() => { const t2 = [...document.querySelectorAll('#view .nsyn .ptag')].find(e => e.textContent === 'sortie 2'); const b = [...document.querySelectorAll('#view .nsyn g')].find(g => g.querySelector('text') && g.querySelector('text').textContent === 'Node 1').querySelector('.box').getBBox(); const tb = t2.getBBox(); return tb.x >= b.x && tb.x + tb.width <= b.x + b.width + 1; });
  expect(tag).toBe(true);
});

test('synoptique réseau : modifier, relier et supprimer des liaisons', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [],
      dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch', ports: { eth: 8 } }, { id: 'v1', name: 'Node 1', kind: 'node', ports: { eth: 2, out: 4 } }, { id: 'v2', name: 'Node 2', kind: 'node', ports: { eth: 2, out: 4 } },
        { id: 'c', name: 'MA3', kind: 'console', ports: { eth: 2 } }],
      netLinks: [{ id: 'n1', kind: 'eth', name: 'C1', a: 'SW1', ap: 1, b: 'Node 1', bp: 1 }] };
  });
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  const box = page.locator('#view details[data-cfg="syno:net:edit"]');
  await expect(box).toHaveAttribute('open', '');
  // clic sur un câble : il est sélectionné et ses champs s'ouvrent
  await page.locator('#view .nsyn .lkhit[data-lk="netLinks:n1"]').click({ force: true });
  await expect(page.locator('#view .nsyn path.lksel')).toHaveCount(1);
  await page.click('#synTools [data-syncfg]');
  const dlg = page.locator('#synCfgDlg');
  await dlg.locator('[data-o=netLinks][data-f=length]').fill('25');
  await dlg.locator('[data-o=netLinks][data-f=length]').press('Tab');
  expect(await page.evaluate(() => state.d.lieu.netLinks[0].length)).toBe(25);
  await expect(page.locator('#view .nsyn')).toContainText('25 m');
  await page.click('#synCfgClose');
  // relier la console au switch en Ethernet : deux clics, premiers ports libres
  await box.locator('[data-synmode=eth]').click();
  await page.locator('#view .nsyn [data-sdev="MA3"]').click();
  await expect(box).toContainText('départ : MA3');
  await page.locator('#view .nsyn [data-sdev="SW1"]').click();
  expect(await page.evaluate(() => state.d.lieu.netLinks.map(l => [l.a, l.ap, l.b, l.bp]))).toEqual([['SW1', 1, 'Node 1', 1], ['MA3', 1, 'SW1', 2]]);
  // une ligne DMX du node 2 vers une position
  await box.locator('[data-synmode=dmx]').click();
  await page.locator('#view .nsyn [data-sdev="Node 2"]').click();
  await box.locator('#synToPos').selectOption('P3 Face');
  expect(await page.evaluate(() => state.d.lieu.dmxLines.map(l => [l.name, l.src, l.port, l.dest]))).toEqual([['DMX A', 'Node 1', 1, 'P1 Lointain'], ['DMX 2', 'Node 2', 1, 'P3 Face']]);
  await expect(page.locator('#view .nsyn [data-spos="P3 Face"]')).toHaveCount(1);
  await page.click('#synTools [data-syncfg]');
  await expect(dlg.locator('[data-o=dmxLines][data-f=name]')).toHaveValue('DMX 2');
  // supprimer la liaison sélectionnée (la dernière créée)
  const n = await page.evaluate(() => state.d.lieu.netLinks.length + state.d.lieu.dmxLines.length);
  await dlg.locator('#synDel').click();
  expect(await page.evaluate(() => state.d.lieu.netLinks.length + state.d.lieu.dmxLines.length)).toBe(n - 1);
});

test('synoptique réseau : modifier un appareil au clic, déplacer boîtes et câbles en glissant', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], dmxLines: [],
      devices: [{ id: 's', name: 'SW1', kind: 'switch', ports: { eth: 8 } }, { id: 'v1', name: 'Node 1', kind: 'node', ports: { eth: 2, out: 4 } }, { id: 'v2', name: 'Node 2', kind: 'node', ports: { eth: 2, out: 4 } }],
      netLinks: [{ id: 'n1', kind: 'eth', name: 'C1', a: 'SW1', ap: 1, b: 'Node 1', bp: 1 }, { id: 'n2', kind: 'eth', name: 'C2', a: 'SW1', ap: 2, b: 'Node 2', bp: 1 }] };
  });
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  const box = page.locator('#view details[data-cfg="syno:net:edit"]');
  // clic sur un appareil : ses réglages et sa fiche de ports
  await page.locator('#view .nsyn [data-sdev="Node 1"]').click();
  await page.click('#synTools [data-syncfg]');
  const dlg = page.locator('#synCfgDlg');
  await expect(dlg.locator('[data-o=devices][data-f=name]')).toHaveValue('Node 1');
  await dlg.locator('[data-o=devices][data-f=ip]').fill('2.0.0.11');
  await dlg.locator('[data-o=devices][data-f=ip]').press('Tab');
  expect(await page.evaluate(() => state.d.lieu.devices.find(d => d.id === 'v1').ip)).toBe('2.0.0.11');
  await expect(page.locator('#view .nsyn')).toContainText('2.0.0.11');
  await expect(dlg.locator('[data-pname]').first()).toBeVisible();
  await expect(dlg.locator('select[data-f=line]')).toBeVisible();
  await dlg.locator('#synDesel').click();
  await page.locator('#view .nsyn').scrollIntoViewIfNeeded();
  // glisser une boîte : décalage gardé dans le dossier
  const g = page.locator('#view .nsyn [data-sdev="Node 2"] .box');
  const b0 = await g.boundingBox();
  await page.mouse.move(b0.x + 40, b0.y + 20); await page.mouse.down(); await page.mouse.move(b0.x + 90, b0.y + 80, { steps: 5 }); await page.mouse.up();
  const offs = await page.evaluate(() => state.d.lieu.settings.synOff);
  expect(Object.keys(offs)).toEqual(['d:v2']);
  expect(offs['d:v2'].dy).toBeGreaterThan(20);
  const b1 = await page.locator('#view .nsyn [data-sdev="Node 2"] .box').boundingBox();
  expect(b1.y).toBeGreaterThan(b0.y + 20);
  // glisser un câble : son tronçon vertical se déplace
  const hit = page.locator('#view .nsyn .lkhit[data-lk="netLinks:n2"]');
  const d0 = await hit.getAttribute('d'), m = d0.match(/H([\d.]+) V/);
  const sv = await page.locator('#view .nsyn svg').boundingBox(), vb = await page.evaluate(() => document.querySelector('#view .nsyn svg').viewBox.baseVal.width);
  const k = sv.width / vb, y1 = +d0.match(/^M[\d.]+ ([\d.]+)/)[1], y2 = +d0.match(/V([\d.]+)/)[1];
  const px = sv.x + +m[1] * k, py = sv.y + ((y1 + y2) / 2) * k;
  await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px + 60, py, { steps: 5 }); await page.mouse.up();
  const r = await page.evaluate(() => state.d.lieu.settings.synRoute);
  expect(r['netLinks:n2']).toBeGreaterThan(30);
  // tout remettre en place
  await box.locator('#synAuto').click();
  expect(await page.evaluate(() => [state.d.lieu.settings.synOff, state.d.lieu.settings.synRoute])).toEqual([undefined, undefined]);
});

test('synoptiques : la page à l’écran suit l’orientation choisie', async ({ page }) => {
  await loadSynthetic(page, d => { d.lieu = { points: [], boards: [], lines: [], consoles: [], dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }], devices: [{ id: 'v1', name: 'Node 1', kind: 'node' }], netLinks: [] }; });
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  const ratio = () => page.locator('#view .synwrap > .syn').evaluate(el => { const r = el.getBoundingClientRect(); return r.height / r.width; });
  expect(await ratio()).toBeCloseTo(210 / 297, 1);
  await page.click('#view details[data-cfg="syno:net:page"] > summary');
  await page.selectOption('#view select[data-synor=net]', 'portrait');
  expect(await ratio()).toBeCloseTo(297 / 210, 1);
});

test('A3 ou A4 : synoptiques et dossier complet', async ({ page }) => {
  await loadSynthetic(page, d => { d.lieu = { points: [], boards: [], lines: [], consoles: [], dmxLines: [{ id: 'd1', name: 'DMX A', src: 'Node 1', port: 1, universe: 1, dest: 'P1 Lointain' }], devices: [{ id: 'v1', name: 'Node 1', kind: 'node' }], netLinks: [] }; });
  await page.click('#tabs button[data-v=syno]');
  await page.click('#view [data-sv=net]');
  await page.click('#view details[data-cfg="syno:net:page"] > summary');
  await page.selectOption('#view select[data-synfmt=net]', 'A3');
  await expect(page.locator('#view details[data-cfg="syno:net:page"] > summary')).toContainText('A3 · paysage');
  expect(await page.evaluate(() => [state.d.lieu.settings.synFmt, $('#pagesize').textContent])).toEqual([{ net: 'A3' }, expect.stringContaining('size: A3 landscape')]);
  // dossier complet en A3 : pages en A4 agrandies à l'impression
  await page.click('#tabs button[data-v=dossier]');
  await page.click('#view details[data-cfg="dos:page"] > summary');
  await page.selectOption('#view select[data-dosfmt]', 'A3');
  expect(await page.evaluate(() => $('#pagesize').textContent)).toContain('@page { size: A3 landscape');
  await page.emulateMedia({ media: 'print' });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  const boxes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map(m => [Math.round(+m[1]), Math.round(+m[2])]);
  expect(boxes[0]).toEqual([1191, 842]);   // A3 paysage en points
});

test('appareils réseau : ligne électrique et puissance, comptées dans la charge de la ligne', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], consoles: [], dmxLines: [], netLinks: [],
      boards: [{ id: 'b1', name: 'TD1', supply: 'tri', amps: 63 }], lines: [{ id: 'l1', name: 'D1', board: 'TD1', kind: 'direct', phase: 'L1', amps: 16, dest: 'Régie' }],
      models: [{ id: 'm1', name: 'GS108', kind: 'switch', eth: 8, power: 15 }],
      devices: [{ id: 's', name: 'SW1', kind: 'switch', model: 'GS108' }, { id: 'v1', name: 'Node 1', kind: 'node' }] };
  });
  await page.click('#tabs button[data-v=net]');
  await page.click('#view [data-nv=net]');
  await page.locator('#view tr:has(input[value="SW1"]) select[data-f=line]').selectOption('D1');
  await page.locator('#view tr:has(input[value="Node 1"]) select[data-f=line]').selectOption('D1');
  expect(await page.evaluate(() => state.d.lieu.devices.map(d => d.line))).toEqual(['D1', 'D1']);
  // puissance d'un appareil sans modèle : dans sa fiche
  await page.locator('#view tr:has(input[value="Node 1"]) [data-devtog]').click();
  await page.locator('#view .dvsheet input[data-f=power]').fill('12');
  await page.locator('#view .dvsheet input[data-f=power]').press('Tab');
  const R = await page.evaluate(() => { const r = lineLoad(state.d.lieu.lines[0]); return [r.w, r.status, lineWho(r)]; });
  expect(R).toEqual([27, 'ok', ['SW1', 'Node 1']]);
  // dans l'onglet Électricité, la ligne liste ses appareils
  await page.click('#tabs button[data-v=elec]');
  await expect(page.locator('#view tr:has(input[value="D1"])')).toContainText('SW1, Node 1');
  // renommer la ligne : les appareils suivent
  const ln = page.locator('#view input[value="D1"]').first(); await ln.fill('D9'); await ln.press('Tab');
  expect(await page.evaluate(() => state.d.lieu.devices.map(d => d.line))).toEqual(['D9', 'D9']);
});

test('gradateurs : voies, branchement, ligne d’alimentation, charge et schéma électrique', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], consoles: [], dmxLines: [], netLinks: [], models: [], devices: [],
      boards: [{ id: 'b1', name: 'TD1', supply: 'tri', amps: 63 }], lines: [{ id: 'l1', name: 'D3', board: 'TD1', kind: 'direct', phase: 'tri', amps: 32, dest: '' }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=elec]');
  await page.click('#addDimmer');
  expect(await page.evaluate(() => state.d.lieu.devices.map(d => [d.name, d.kind, d.dimCh]))).toEqual([['GRADA1', 'dimmer', 12]]);
  const row = page.locator('#view .dimtab tbody tr').first();
  await row.locator('select[data-f=line]').selectOption('D3');
  const ch = row.locator('input[data-f=dimCh]'); await ch.fill('6'); await ch.press('Tab');
  await page.locator('#view .dimtab select[data-f=dimCtl]').selectOption('both');
  await page.locator('#view .dimtab button[data-dimmake]').click();
  const L = await page.evaluate(() => state.d.lieu.lines.filter(l => l.board === 'GRADA1').map(l => [l.name, l.phase, l.kind, l.amps]));
  expect(L).toEqual([1, 2, 3, 4, 5, 6].map(i => ['GRADA1-' + i, ['L1', 'L2', 'L3'][(i - 1) % 3], 'grada', 10]));
  // commande Ethernet + DMX : un port de chaque
  expect(await page.evaluate(() => { const c = devCounts(state.d.lieu.devices[0]); return [c.eth, c.in]; })).toEqual([1, 1]);
  // un projecteur sur une voie : sa puissance remonte au gradateur, puis à sa ligne d'alimentation
  const R = await page.evaluate(() => {
    const f = state.d.fixtures[0]; f.circuit = 'GRADA1-2'; state.d.types[f.type].power = 1000;
    const r = lineLoad(state.d.lieu.lines.find(l => l.name === 'D3')), b = boardLoad(dimBoard(state.d.lieu.devices[0]));
    render(); return [r.w, lineWho(r), b.w, Math.round(b.A.L2 * 100) / 100];
  });
  expect(R).toEqual([1000, ['GRADA1'], 1000, 4.35]);
  // la voie se range sous le gradateur dans le tableau des lignes
  await expect(page.locator('#view tr:has(input[value="GRADA1-1"]) select[data-lf=board]')).toHaveValue('GRADA1');
  // schéma électrique : un bloc pour le gradateur, avec sa ligne d'alimentation
  await page.evaluate(() => { state.synView = 'elec'; state.d.lieu.settings.elecSyn = 'list'; });
  await page.click('#tabs button[data-v=syno]');
  const g = page.locator('#view .syn svg[aria-label="GRADA1"]');
  await expect(g).toContainText('alimenté par D3 (TD1)');
  await expect(g).toContainText('GRADA1-6');
  // renommer le gradateur : ses voies suivent
  await page.click('#tabs button[data-v=elec]');
  const nm = page.locator('#view .dimtab input[data-f=name]'); await nm.fill('G2'); await nm.press('Tab');
  expect(await page.evaluate(() => state.d.lieu.lines.filter(l => l.board === 'G2').length)).toBe(6);
});

test('schéma électrique : colonnes, lignes comme câbles, édition, tirer une ligne et glisser', async ({ page }) => {
  await loadSynthetic(page, d => {
    const pos = [...new Set(d.fixtures.map(f => f.position))];
    d.lieu = { points: pos.map((p, i) => ({ id: 'p' + i, name: p })), consoles: [], dmxLines: [], netLinks: [], models: [],
      devices: [{ id: 'g', name: 'GRADA1', kind: 'dimmer', dimCh: 3, dimSupply: 'tri', dimCtl: 'dmx', dimAmps: 10, dimOut: 'grada', line: 'TD-3' }],
      boards: [{ id: 'b0', name: 'TGBT', supply: 'tri', amps: 125 }, { id: 'b1', name: 'TD', supply: 'tri', amps: 63, line: 'T1' }],
      lines: [{ id: 't1', name: 'T1', board: 'TGBT', kind: 'direct', phase: 'tri', amps: 63 },
        { id: 'a', name: 'TD-1', board: 'TD', kind: 'direct', phase: 'L1', amps: 16, dest: pos[0] }, { id: 'c', name: 'TD-3', board: 'TD', kind: 'direct', phase: 'tri', amps: 32 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { dimMakeLines(state.d.lieu.devices[0]); const f = state.d.fixtures[0]; f.circuit = 'TD-1'; state.d.types[f.type].power = 1000; state.synView = 'elec'; });
  await page.click('#tabs button[data-v=syno]');
  // colonnes : TGBT, TD (alimenté par T1), gradateur, arrivées
  const xs = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.esyn [data-enode]')].map(g => [g.dataset.enode, Math.round(g.getBBox().x)])));
  expect(xs['b:b0']).toBeLessThan(xs['b:b1']); expect(xs['b:b1']).toBeLessThan(xs['d:g']);
  // la charge du tableau divisionnaire remonte par sa ligne d'alimentation
  expect(await page.evaluate(() => [lineLoad(state.d.lieu.lines[0]).w, lineWho(lineLoad(state.d.lieu.lines[0]))])).toEqual([1000, ['TD']]);
  // nom des lignes dans les boîtes, au départ et à l'arrivée
  await expect(page.locator('.esyn .ptag', { hasText: 'TD-1 L1' })).toHaveCount(1);
  // clic sur un câble : sa ligne s'édite
  await page.locator('.esyn .lkhit[data-lk="lines:a"]').dispatchEvent('click');
  await page.click('#synTools [data-syncfg]');
  await expect(page.locator('#synCfgDlg input[data-lf=name]')).toHaveValue('TD-1');
  await page.locator('#synCfgDlg input[data-lf=amps]').fill('20');
  await page.locator('#synCfgDlg input[data-lf=amps]').press('Tab');
  expect(await page.evaluate(() => state.d.lieu.lines.find(l => l.id === 'a').amps)).toBe(20);
  // clic sur un tableau : ses réglages
  await page.locator('#synDesel').click();
  await page.locator('.esyn [data-enode="b:b1"] text').first().click();
  await page.click('#synTools [data-syncfg]');
  await expect(page.locator('#synCfgDlg input[data-bf=name]')).toHaveValue('TD');
  await page.click('#synCfgClose');
  // tirer une ligne du tableau TD vers une position (liste)
  await page.locator('[data-synmode=line]').click();
  await page.locator('.esyn [data-enode="b:b1"] text').first().click();
  const p1 = await page.evaluate(() => state.d.lieu.points[1].name);
  await page.locator('#esToPos').selectOption(p1);
  const nl = await page.evaluate(() => state.d.lieu.lines[state.d.lieu.lines.length - 1]);
  expect([nl.board, nl.dest, nl.phase]).toEqual(['TD', p1, 'L1']);
  // glisser le gradateur : décalage gardé
  await page.keyboard.press('Escape');
  const box = await page.locator('.esyn [data-enode="d:g"]').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + 20, box.y + 80, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(() => state.d.lieu.settings.synOffE['d:g'].dy)).toBeGreaterThan(10);
  // présentation en liste unifilaire, toujours disponible
  await page.locator('#esMode').selectOption('list');
  await expect(page.locator('#view .syn svg[aria-label="TD"]')).toHaveCount(1);
});

test('plan : un pont du MVR se dessine tube par tube (membrures et diagonales), pas comme une boîte', async ({ page }) => {
  await loadSynthetic(page);
  const r = await page.evaluate(async () => {
    await loadThree(); const T = window.THREE, pos = [];
    // prisme carré de A à B (section ±20 mm en y et z) : 12 triangles
    const prism = (A, B) => {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => [0, u * 20, w * 20]), P = (E, k) => E.map((v, i) => v + c[k][i]);
      const a = [0, 1, 2, 3].map(k => P(A, k)), b = [0, 1, 2, 3].map(k => P(B, k)), tri = (...q) => q.forEach(v => pos.push(...v));
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; tri(a[k], a[k2], b[k2]); tri(a[k], b[k2], b[k]); }
      tri(a[0], a[1], a[2]); tri(a[0], a[2], a[3]); tri(b[0], b[2], b[1]); tri(b[0], b[3], b[2]);
    };
    prism([0, 0, 500], [4000, 0, 500]); prism([0, 0, -500], [4000, 0, -500]);   // deux membrures
    prism([0, 0, 0], [400, 300, 0]); prism([400, 300, 0], [800, 0, 0]);          // une diagonale en zigzag, d'un seul tenant
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const m = new T.Mesh(g); m.updateMatrixWorld(true);
    const parts = meshComps(T, m);
    // un cube : une seule pièce
    const cube = new T.Mesh(new T.BoxGeometry(1000, 1000, 1000)); cube.updateMatrixWorld(true);
    return [parts.length, parts.map(q => q.p.length / 3).sort((x, y) => x - y), meshComps(T, cube).length];
  });
  expect(r[0]).toBe(4);
  expect(r[1]).toEqual([8, 8, 8, 8]);
  expect(r[2]).toBe(1);
});

test('inventaire : une longue liste de modes reste repliée (modes utilisés d’abord)', async ({ page }) => {
  await loadSynthetic(page);
  const k = await page.evaluate(() => {
    const f = state.d.fixtures[0], ty = state.d.types[f.type];
    ty.modes = { 'Mode 1': 8, 'Mode 2': 16, 'Mode 3': 24, 'Extended': 32, 'Basic': 4, 'Pixel': 120 };
    state.d.fixtures.filter(x => x.type === f.type).forEach(x => { x.mode = 'Extended'; });
    state.invView = 'inv'; render(); return f.type;
  });
  await page.click('#tabs button[data-v=inventory]');
  const sum = page.locator('#view .invmodes summary').first();
  await expect(sum).toContainText('Extended (32)');
  await expect(sum).toContainText('+ 5 modes');
  await expect(page.locator('#view .invmodes div').first()).toBeHidden();
  await sum.click();
  await expect(page.locator('#view .invmodes div', { hasText: 'Pixel (120)' })).toBeVisible();
});

test('inventaire : bouton 3D par type, aperçu qui tourne sur lui-même', async ({ page }) => {
  await loadSynthetic(page);
  await page.click('#tabs button[data-v=inventory]');
  const n = await page.evaluate(() => Object.keys(state.d.types).length);
  await expect(page.locator('#view [data-tt]')).toHaveCount(n);
  await page.locator('#view [data-tt]').first().click();
  await expect(page.locator('#ttDlg')).toBeVisible();
  await expect(page.locator('#ttStage[data-ready] canvas')).toHaveCount(1);
  await expect(page.locator('#ttInfo')).toContainText('mm');
  // elle tourne toute seule, et s'arrête sur « Pause »
  const turn = () => page.evaluate(() => new Promise(r => { const sc = []; requestAnimationFrame(() => { sc.push(TT.renderer && 1); setTimeout(() => r(sc), 50); }); }));
  await turn();
  await page.click('#ttPause'); await expect(page.locator('#ttPause')).toHaveText('Tourner');
  // retourner plusieurs fois : le projecteur reste centré dans le cadre
  for (let i = 0; i < 5; i++) await page.click('#ttFlip');
  const c = await page.evaluate(() => { const T = window.THREE, tl = TT.tilt, sc = tl.parent.parent; const sx = sc.rotation.x, sy = tl.parent.rotation.y; sc.rotation.x = 0; tl.parent.rotation.y = 0; sc.updateMatrixWorld(true);
    const v = new T.Box3().setFromObject(tl).getCenter(new T.Vector3()); sc.rotation.x = sx; tl.parent.rotation.y = sy; return [v.x, v.y, v.z].map(q => Math.abs(q)); });
  c.forEach(q => expect(q).toBeLessThan(1e-3));
  await page.click('#ttClose');
  await expect(page.locator('#ttDlg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => TT.renderer)).toBeNull();
});

test('étiquettes de tête : règle graduée avec la place de chaque projecteur (0 = axe)', async ({ page }) => {
  await loadSynthetic(page);
  await page.evaluate(() => {
    state.d.fixtures.forEach((f, i) => { f.x = -2.4 + i * 1.2; });
    state.d.lieu.points.forEach(p => { p.length = 8; });
    state.labView = 'heads'; state.tab = 'labels'; render();
  });
  const r = page.locator('.phead svg.ruler').first();
  await expect(r).toHaveCount(1);
  await expect(r).toContainText('AXE');
  await expect(r).toContainText('J 2,40');
  await expect(r).toContainText('JARDIN');
  // graduations : 8 m de long centrés sur l'axe, un trait par mètre coté de 4 à 4
  const ticks = await r.locator('text').allTextContents();
  expect(ticks.filter(x => x === '4').length).toBe(2);
  // la cote est aussi dans le tableau
  await expect(page.locator('.phead table').first()).toContainText('J 2,40');
});

test('schéma électrique : un gradateur de 128 voies se dessine en câbles groupés par arrivée, détaillables', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [{ id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }], consoles: [], dmxLines: [], netLinks: [], models: [],
      devices: [{ id: 'g1', name: 'GRADA1', kind: 'dimmer', dimCh: 128, dimSupply: 'tri', dimCtl: 'dmx', dimAmps: 10, dimOut: 'grada', line: 'G1' }],
      boards: [{ id: 'b0', name: 'TGBT', supply: 'tri', amps: 400 }], lines: [{ id: 'x1', name: 'G1', board: 'TGBT', kind: 'direct', phase: 'tri', amps: 125 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { const L = state.d.lieu; dimMakeLines(L.devices[0]); L.lines.filter(l => l.board === 'GRADA1').forEach((l, i) => { if (i < 100) l.dest = i < 50 ? 'P1' : 'P2'; }); state.synView = 'elec'; });
  await page.click('#tabs button[data-v=syno]');
  // 1 câble TGBT → GRADA1, 2 câbles groupés vers P1 et P2, 1 bout « libres »
  expect(await page.locator('.esyn path.lkhit').count()).toBe(4);
  await expect(page.locator('.esyn .ptag', { hasText: '1–50' })).toHaveCount(2);
  await expect(page.locator('.esyn')).toContainText('28 libres');
  // clic sur un câble groupé : ses lignes, et la case pour tout détailler
  await page.locator('.esyn path.lkhit[data-lk^="lines:Bd:g1>p:P2"]').dispatchEvent('click');
  await page.click('#synTools [data-syncfg]');
  await expect(page.locator('#synCfgDlg')).toContainText('50 lignes');
  await page.locator('#synCfgDlg input[data-esexp]').click();
  expect(await page.locator('.esyn path.lkhit').count()).toBe(129);
});

test('aide : les textes d’aide deviennent des « ? » (info-bulle, section Aide), recherche, info-bulles des boutons', async ({ page }) => {
  await loadSynthetic(page);
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=univ]');
  // plus de paragraphe d'aide dans la vue : il est passé dans le « ? » du titre
  await expect(page.locator('#view p.hint')).toHaveCount(0);
  await expect(page.locator('#viewHelp')).toHaveAttribute('data-help', 'unHint');
  await page.hover('#viewHelp');
  await expect(page.locator('#tip.on')).toContainText('Numéro sACN');
  // clic : la section Aide s'ouvre sur la bonne section, le texte surligné
  await page.click('#viewHelp');
  await expect(page.locator('#helpDlg')).toBeVisible();
  await expect(page.locator('#helpNav button.on')).toHaveText('DMX et réseau');
  await expect(page.locator('#helpBody p.hlit')).toContainText('Numéro sACN');
  // recherche
  await page.fill('#helpQ', 'règle graduée');
  await expect(page.locator('#helpBody section')).toHaveCount(1);
  await page.click('#helpClose');
  // touche « ? » : l'aide
  await page.keyboard.press('?');
  await expect(page.locator('#helpDlg')).toBeVisible();
  await page.keyboard.press('Escape');
  // les boutons à title ont une vraie info-bulle
  await page.hover('#undoBtn');
  await expect(page.locator('#tip.on')).toBeVisible();
  // dans une boîte : le « ? » se range dans son titre
  await page.click('#tabs button[data-v=dossier]');
  await expect(page.locator('#view details[data-cfg="dos:cart"] > summary .hlp')).toHaveCount(1);
});

test('électricité : sabots, onduleurs et boîtiers de scène (prises), dans les tableaux et le schéma', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [{ id: 'p1', name: 'P1' }], consoles: [], dmxLines: [], netLinks: [], models: [], devices: [{ id: 'c1', name: 'MA2', kind: 'console', power: 2500 }],
      boards: [{ id: 'b0', name: 'TGBT', supply: 'tri', amps: 250 }], lines: [{ id: 'l1', name: 'S1', board: 'TGBT', kind: 'direct', phase: 'tri', amps: 63 }, { id: 'l2', name: 'O1', board: 'TGBT', kind: 'direct', phase: 'L1', amps: 16 }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=elec]');
  await page.click('#view [data-addbk=sabot]');
  await page.click('#view [data-addbk=ups]');
  await page.click('#addSbox');
  const k = await page.evaluate(() => state.d.lieu.boards.map(b => [b.name, b.kind || 'board']));
  expect(k).toEqual([['TGBT', 'board'], ['Sabot 1', 'sabot'], ['Onduleur 1', 'ups']]);
  // onduleur 3000 VA / 2700 W alimentant une console de 2500 W puis 3000 W : surcharge
  await page.evaluate(() => { const L = state.d.lieu; L.boards[1].line = 'S1'; L.boards[2].line = 'O1';
    L.lines.push({ id: 'u1', name: 'U1', board: 'Onduleur 1', kind: 'direct', phase: 'L1', amps: 10 }, { id: 's1', name: 'S1-1', board: 'Sabot 1', kind: 'direct', phase: 'L2', amps: 16, dest: 'BS 1', socket: '2', plug: 'P17 16 A mono' });
    L.devices[0].line = 'U1'; render(); });
  expect(await page.evaluate(() => { const b = state.d.lieu.boards[2], R = boardLoad(b); return [Math.round(R.upsPct), R.over]; })).toEqual([93, false]);
  await page.evaluate(() => { state.d.lieu.devices[0].power = 3000; render(); });
  expect(await page.evaluate(() => boardLoad(state.d.lieu.boards[2]).over)).toBe(true);
  // le boîtier liste ses prises ; renommer le boîtier suit dans les lignes
  await expect(page.locator('#view tr:has(input[data-sbf=name])')).toContainText('2 : S1-1');
  const nm = page.locator('#view input[data-sbf=name]'); await nm.fill('BS Jardin'); await nm.press('Tab');
  expect(await page.evaluate(() => state.d.lieu.lines.find(l => l.id === 's1').dest)).toBe('BS Jardin');
  // schéma : sabot, onduleur et boîtier ont leur boîte, la prise est notée à l'arrivée
  await page.evaluate(() => { state.synView = 'elec'; state.d.lieu.settings.elecSyn = 'graph'; });
  await page.click('#tabs button[data-v=syno]');
  await expect(page.locator('.esyn [data-enode^="s:"]')).toHaveCount(1);
  await expect(page.locator('.esyn .ptag', { hasText: 'P2 S1-1' })).toHaveCount(1);
  await expect(page.locator('.esyn')).toContainText('Onduleur');
  await expect(page.locator('.esyn')).toContainText('Boîtier de scène');
});

test('baies : appareils rangés par U, emplacement de la baie dans la salle, plan de baie et recouvrements', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], consoles: [], dmxLines: [], netLinks: [], boards: [], lines: [],
      models: [{ id: 'm1', name: 'SW24', kind: 'switch', eth: 24, ru: 1 }, { id: 'm2', name: 'N8', kind: 'node', eth: 1, dmxOut: 8, ru: 2 }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', model: 'SW24' }, { id: 'b', name: 'NODE1', kind: 'node', model: 'N8' }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=racks]');
  await page.click('#addRack');
  const loc = page.locator('#view input[data-o=racks][data-f=location]'); await loc.fill('Régie'); await loc.press('Tab');
  // ranger les appareils dans la baie (onglet Appareils)
  await page.click('#view .subtabs button[data-nv=net]');
  await page.locator('#view tr:has(input[value=SW1]) select[data-f=rack]').selectOption('Baie 1');
  await page.locator('#view tr:has(input[value=NODE1]) select[data-f=rack]').selectOption('Baie 1');
  await expect(page.locator('#view tr:has(input[value=SW1]) input[data-f=location]')).toHaveAttribute('placeholder', 'Régie');
  const u = page.locator('#view tr:has(input[value=NODE1]) input[data-f=rackU]'); await u.fill('12'); await u.press('Tab');
  // NODE1 (2 U) posé à 12 dans une baie de 12 U : il déborde ; à 10 il tient, SW1 se place au premier U libre (12)
  let R = await page.evaluate(() => { const L = rackLayout(state.d.lieu.racks[0]); return [L.occ, L.bad.size]; });
  expect(R).toEqual([3, 1]);
  await page.evaluate(() => { state.d.lieu.devices[1].rackU = 10; render(); });
  R = await page.evaluate(() => { const L = rackLayout(state.d.lieu.racks[0]); return [L.bad.size, L.out.find(q => q.d.name === 'SW1').u]; });
  expect(R).toEqual([0, 12]);
  // renommer la baie : les appareils suivent ; l'étiquette réseau donne la baie et son emplacement
  await page.click('#view .subtabs button[data-nv=racks]');
  await expect(page.locator('#view .rackcard svg [data-rkdev]')).toHaveCount(2);
  const nm = page.locator('#view input[data-o=racks][data-f=name]'); await nm.fill('Baie régie'); await nm.press('Tab');
  expect(await page.evaluate(() => state.d.lieu.devices.map(d => d.rack))).toEqual(['Baie régie', 'Baie régie']);
  expect(await page.evaluate(() => devPlace(state.d.lieu.devices[1]))).toBe('Baie régie U10 · Régie');
});

test('modèles : hauteur en baie (U) renseignée dans le modèle, reprise par les appareils (sauf réglage propre)', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], consoles: [], dmxLines: [], netLinks: [], boards: [], lines: [], racks: [{ id: 'r', name: 'B', units: 10 }],
      models: [{ id: 'm1', name: 'N8', kind: 'node', eth: 1, dmxOut: 8 }], devices: [{ id: 'a', name: 'NODE1', kind: 'node', model: 'N8', rack: 'B' }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=models]');
  await expect(page.locator('#view table.grid thead th').nth(4)).toHaveText('U');
  const ru = page.locator('#view input[data-o=models][data-f=ru]'); await ru.fill('2'); await ru.press('Tab');
  expect(await page.evaluate(() => devRu(state.d.lieu.devices[0]))).toBe(2);
  await page.evaluate(() => { state.d.lieu.devices[0].ru = 3; });
  expect(await page.evaluate(() => devRu(state.d.lieu.devices[0]))).toBe(3);
});

test('synoptique réseau : couleur des appareils selon leur baie, légende des baies, couleur réglable', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], dmxLines: [], boards: [], lines: [], consoles: [], models: [],
      racks: [{ id: 'r1', name: 'Baie régie', units: 8 }, { id: 'r2', name: 'Baie plateau', units: 6, color: '#00aa00' }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', rack: 'Baie régie' }, { id: 'b', name: 'NODE1', kind: 'node', rack: 'Baie plateau' }, { id: 'c', name: 'NODE2', kind: 'node' }],
      netLinks: [{ id: 'n1', a: 'SW1', ap: 1, b: 'NODE1', bp: 1 }, { id: 'n2', a: 'SW1', ap: 2, b: 'NODE2', bp: 1 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await expect(page.locator('.nsyn g.rk[data-sdev=NODE1]')).toHaveAttribute('style', '--rk:#00aa00');
  await expect(page.locator('.nsyn g.rk[data-sdev=SW1]')).toHaveAttribute('style', '--rk:#2f7dd1');
  await expect(page.locator('.nsyn g.rk0[data-sdev=NODE2]')).toHaveCount(1);
  await expect(page.locator('.nsyn svg')).toContainText('hors baie');
});

test('synoptique réseau : une liaison entre deux appareils de la même baie prend la couleur de la baie', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], models: [],
      racks: [{ id: 'r1', name: 'Baie régie', units: 8, color: '#cc0000' }, { id: 'r2', name: 'Baie plateau', units: 6 }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', rack: 'Baie régie' }, { id: 'b', name: 'NODE1', kind: 'node', rack: 'Baie régie' }, { id: 'c', name: 'NODE2', kind: 'node', rack: 'Baie plateau' }, { id: 's', name: 'SPL', kind: 'splitter', rack: 'Baie régie' }],
      netLinks: [{ id: 'n1', a: 'SW1', ap: 1, b: 'NODE1', bp: 1 }, { id: 'n2', a: 'SW1', ap: 2, b: 'NODE2', bp: 1 }],
      dmxLines: [{ id: 'x1', name: 'L1', src: 'NODE1', port: 1, dest: 'SPL', destPort: 1, universe: 1 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await expect(page.locator('.nsyn path[data-lk="netLinks:n1"]:not(.lkhit)')).toHaveAttribute('stroke', '#cc0000');
  await expect(page.locator('.nsyn path[data-lk="netLinks:n2"]:not(.lkhit)')).toHaveAttribute('stroke', 'var(--ink)');
  await expect(page.locator('.nsyn path[data-lk="dmxLines:x1"]:not(.lkhit)')).toHaveAttribute('stroke', '#cc0000');
});

test('synoptiques : sélection multiple (Maj + clic, cadre), aligner, répartir, ajouter et supprimer depuis le schéma', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1300 });
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], models: [], dmxLines: [], racks: [],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch' }, { id: 'b', name: 'NODE1', kind: 'node' }, { id: 'c', name: 'NODE2', kind: 'node' }, { id: 'e', name: 'NODE3', kind: 'node' }],
      netLinks: [{ id: 'n1', a: 'SW1', ap: 1, b: 'NODE1', bp: 1 }, { id: 'n2', a: 'SW1', ap: 2, b: 'NODE2', bp: 1 }, { id: 'n3', a: 'SW1', ap: 3, b: 'NODE3', bp: 1 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  const pos = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.nsyn [data-skey]')].map(g => [g.dataset.skey, synBox(g)])));
  // Maj + clic : deux boîtes ; aligner en haut
  await page.locator('.nsyn [data-skey="d:a"]').click();
  await page.locator('.nsyn [data-skey="d:e"]').click({ modifiers: ['Shift'] });
  await expect(page.locator('#synTools .stcount')).toHaveText('2 éléments sélectionnés');
  await page.click('[data-align=top]');
  let P = await pos(); expect(Math.round(P['d:a'].y)).toBe(Math.round(P['d:e'].y));
  // trois boîtes : répartir verticalement à écarts égaux
  await page.evaluate(() => { state.synMulti = new Set(['d:b', 'd:c', 'd:e']); synMarkSel(); });
  await page.evaluate(() => { state.d.lieu.settings.synOff['d:c'] = { dx: 0, dy: 140 }; render(); });
  await page.click('[data-distrib=v]');
  P = await pos(); const s = ['d:b', 'd:c', 'd:e'].map(k => P[k]).sort((p, q) => p.y - q.y);
  expect(Math.abs((s[1].y - s[0].y - s[0].h) - (s[2].y - s[1].y - s[1].h))).toBeLessThan(2);
  // cadre de sélection dans le vide
  const svg = await page.locator('.nsyn svg').boundingBox();
  await page.mouse.move(svg.x + 5, svg.y + svg.height - 5); await page.mouse.down(); await page.mouse.move(svg.x + svg.width - 5, svg.y + 30, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(() => state.synMulti.size)).toBe(4);
  // ajouter un splitter depuis le schéma, puis le supprimer au clavier
  await page.selectOption('#synAdd', 'dev:splitter');
  const id = await page.evaluate(() => state.d.lieu.devices.find(d => d.kind === 'splitter').id);
  await expect(page.locator(`.nsyn [data-skey="d:${id}"]`)).toHaveCount(1);
  await expect(page.locator('#synCfgDlg')).toBeVisible();   // sa fiche s'ouvre
  await page.click('#synCfgClose');
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => state.d.lieu.devices.some(d => d.kind === 'splitter'))).toBe(false);
  // schéma électrique : ajouter un sabot et un boîtier de scène, ils apparaissent
  await page.evaluate(() => { state.synView = 'elec'; render(); });
  await page.selectOption('#synAdd', 'sabot'); await page.click('#synCfgClose');
  await page.selectOption('#synAdd', 'sbox'); await page.click('#synCfgClose');
  await expect(page.locator('.esyn [data-skey^="s:"]')).toHaveCount(1);
  expect(await page.evaluate(() => state.d.lieu.boards.map(b => b.kind))).toEqual(['sabot']);
});

test('synoptique réseau : une console ajoutée dans le schéma apparaît dans l’onglet Consoles (et part avec lui)', async ({ page }) => {
  await loadSynthetic(page, d => { d.lieu = { points: [], boards: [], lines: [], consoles: [], models: [], dmxLines: [], racks: [], devices: [], netLinks: [] }; });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await page.selectOption('#synAdd', 'dev:console'); await page.click('#synCfgClose');
  expect(await page.evaluate(() => state.d.lieu.consoles.map(c => [c.name, c.device]))).toEqual([['Console 1', 'Console 1']]);
  // un appareil passé en type console dans sa fiche aussi
  await page.selectOption('#synAdd', 'dev:node');
  await page.locator('#synCfgDlg select[data-f=kind]').first().selectOption('console');
  expect(await page.evaluate(() => state.d.lieu.consoles.length)).toBe(2);
  await page.click('#synCfgClose');
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=console]');
  await expect(page.locator('#view')).toContainText('Console 1');
  // supprimé du schéma : la console part aussi
  await page.click('#tabs button[data-v=syno]');
  await page.evaluate(() => { state.synMulti = new Set(['d:' + state.d.lieu.devices[0].id]); synDeleteSel(); });
  expect(await page.evaluate(() => state.d.lieu.consoles.map(c => c.name))).toEqual(['Node DMX 1']);
});

test('synoptiques : configurer un appareil dans une fenêtre (bouton ou double-clic) ; switch administrable dans son modèle', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], dmxLines: [], racks: [], models: [{ id: 'm', name: 'GS108', kind: 'switch', eth: 8 }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', model: 'GS108' }, { id: 'b', name: 'NODE1', kind: 'node' }], netLinks: [{ id: 'n1', a: 'SW1', ap: 1, b: 'NODE1', bp: 1 }] };
  });
  await openCfg(page);
  // modèle : case « administrable »
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=models]');
  await page.locator('#view input[data-o=models][data-f=managed]').check();
  expect(await page.evaluate(() => state.d.lieu.models[0].managed)).toBe(true);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await expect(page.locator('.nsyn [data-sdev=SW1]')).toContainText('administrable');
  // clic : sélection (la fiche ne s'ouvre pas dans la page) ; bouton Configurer : la fenêtre
  await page.locator('.nsyn [data-skey="d:a"]').click();
  await expect(page.locator('#synTools .stcount')).toHaveText('▸ SW1');
  await expect(page.locator('#synCfgDlg')).toHaveCount(0);
  await page.click('#synTools [data-syncfg]');
  const dlg = page.locator('#synCfgDlg');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('Switch administrable');
  // une modification garde la fenêtre ouverte, et Tab mène au champ suivant
  const ip = dlg.locator('input[data-f=ip]'); await ip.fill('2.0.0.10'); await ip.press('Tab');
  await expect(dlg).toBeVisible();
  expect(await page.evaluate(() => [state.d.lieu.devices[0].ip, document.activeElement.dataset.f])).toEqual(['2.0.0.10', 'location']);
  await page.click('#synCfgClose');
  await expect(dlg).toHaveCount(0);
  // double-clic : la fenêtre directement
  await page.locator('.nsyn [data-skey="d:b"]').dblclick();
  await expect(page.locator('#synCfgDlg input[data-f=name]').first()).toHaveValue('NODE1');
});

test('synoptiques : liaisons d’un appareil configurées dans sa fenêtre (lien « Liaisons »)', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [{ id: 'p', name: 'FACE' }], boards: [], lines: [], consoles: [], dmxLines: [], racks: [], models: [{ id: 'm', name: 'GS108', kind: 'switch', eth: 8 }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', model: 'GS108' }, { id: 'b', name: 'NODE1', kind: 'node' }, { id: 'c', name: 'NODE2', kind: 'node' }], netLinks: [{ id: 'n1', a: 'SW1', ap: 1, b: 'NODE1', bp: 1 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await page.locator('.nsyn [data-skey="d:a"]').dblclick();
  const dlg = page.locator('#synCfgDlg');
  await expect(dlg).toBeVisible();
  // le lien « Liaisons » ouvre la section dans la fenêtre (on reste dans les synoptiques)
  await dlg.locator('[data-cfglinks]').click();
  await expect(dlg).toBeVisible();
  expect(await page.evaluate(() => state.tab)).toBe('syno');
  const sec = dlg.locator('#cfgLinks');
  await expect(sec).toContainText('Liaisons de SW1');
  await expect(sec.locator('.cfglk')).toHaveCount(1);
  // modifier : longueur, puis arrivée
  const len = sec.locator('input[data-o=netLinks][data-f=length]'); await len.fill('15'); await len.press('Tab');
  expect(await page.evaluate(() => state.d.lieu.netLinks[0].length)).toBe(15);
  // ajouter une liaison Ethernet : départ SW1 au premier port libre, arrivée à choisir
  await dlg.locator('[data-lkadd=eth]').click();
  await expect(dlg.locator('#cfgLinks .cfglk')).toHaveCount(2);
  let nl = await page.evaluate(() => state.d.lieu.netLinks[1]);
  expect([nl.a, nl.ap, nl.b]).toEqual(['SW1', 2, '']);
  await dlg.locator(`#cfgLinks select[data-o=netLinks][data-id="${nl.id}"][data-f=b]`).selectOption('NODE2');
  expect(await page.evaluate(() => state.d.lieu.netLinks[1].b)).toBe('NODE2');
  await expect(dlg).toBeVisible();
  // supprimer la première
  await dlg.locator('[data-lkdel="netLinks:n1"]').click();
  await expect(dlg.locator('#cfgLinks .cfglk')).toHaveCount(1);
  expect(await page.evaluate(() => state.d.lieu.netLinks.map(l => l.b))).toEqual(['NODE2']);
  // un node : ajout d'une ligne DMX en sortie
  await page.click('#synCfgClose');
  await page.locator('.nsyn [data-skey="d:b"]').dblclick();
  await page.locator('#synCfgDlg [data-cfglinks]').click();
  await page.locator('#synCfgDlg [data-lkadd=dmxout]').click();
  const dl = await page.evaluate(() => state.d.lieu.dmxLines[0]);
  expect(dl.src).toBe('NODE1');
  await page.locator(`#synCfgDlg select[data-o=dmxLines][data-f=dest]`).selectOption('FACE');
  expect(await page.evaluate(() => state.d.lieu.dmxLines[0].dest)).toBe('FACE');
});

test('réseau : pas d’IP ni de liaison Ethernet/fibre sans port ; switch non administrable sans IP ni VLAN', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1000 });
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], consoles: [], dmxLines: [], racks: [], netLinks: [],
      models: [{ id: 'm1', name: 'GS108', kind: 'switch', eth: 8 }, { id: 'm2', name: 'GS724', kind: 'switch', eth: 22, sfp: 2, managed: true }],
      devices: [{ id: 'a', name: 'SW1', kind: 'switch', model: 'GS108', ip: '2.0.0.9' }, { id: 'b', name: 'SW2', kind: 'switch', model: 'GS724' }, { id: 'c', name: 'SPLIT', kind: 'splitter' }, { id: 'n', name: 'NODE1', kind: 'node' }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=net]');
  const ip = id => page.locator(`#view input[data-o=devices][data-id=${id}][data-f=ip]`);
  await expect(ip('a')).toBeDisabled(); await expect(ip('c')).toBeDisabled();
  await expect(ip('b')).toBeEnabled(); await expect(ip('n')).toBeEnabled();
  expect(await page.evaluate(() => netIssues().get('a') || [])).toEqual([]);
  await page.click('#view [data-devtog=a]');
  await expect(page.locator('#view input[data-pvlan=e1][data-id=a]')).toBeDisabled();
  await expect(page.locator('#view input[data-o=devices][data-id=a][data-f=mac]')).toBeEnabled();
  await page.click('#view [data-devtog=c]');
  await expect(page.locator('#view input[data-o=devices][data-id=c][data-f=mac]')).toBeDisabled();
  // fenêtre de configuration du splitter : ni Ethernet ni fibre à ajouter ; un switch sans SFP : pas de fibre
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await page.locator('.nsyn [data-skey="d:c"]').click(); await page.click('#synTools [data-syncfg]');
  await page.locator('#synCfgDlg [data-cfglinks]').click();
  await expect(page.locator('#synCfgDlg [data-lkadd=eth]')).toHaveCount(0);
  await expect(page.locator('#synCfgDlg [data-lkadd=fiber]')).toHaveCount(0);
  await expect(page.locator('#synCfgDlg [data-lkadd=dmxout]')).toHaveCount(1);
  await expect(page.locator('#synCfgDlg #cfgLinks')).not.toContainText('se règlent ici');
  await expect(page.locator('#synCfgDlg input[data-f=ip]')).toBeDisabled();
  await page.click('#synCfgClose');
  await page.locator('.nsyn [data-skey="d:a"]').click(); await page.click('#synTools [data-syncfg]');
  await page.locator('#synCfgDlg [data-cfglinks]').click();
  await expect(page.locator('#synCfgDlg [data-lkadd=eth]')).toHaveCount(1);
  await expect(page.locator('#synCfgDlg [data-lkadd=fiber]')).toHaveCount(0);
  await page.click('#synCfgClose');
  // relier en Ethernet : le splitter est refusé
  await page.click('[data-synmode=eth]');
  await page.locator('.nsyn [data-sdev=SPLIT]').click();
  await expect(page.locator('#view')).toContainText('SPLIT n’a pas de port de ce type');
  expect(await page.evaluate(() => state.synFrom)).toBeNull();
  await page.locator('.nsyn [data-sdev=SW1]').click(); await page.locator('.nsyn [data-sdev=NODE1]').click();
  expect(await page.evaluate(() => state.d.lieu.netLinks.map(l => l.a + '>' + l.b))).toEqual(['SW1>NODE1']);
});

test('consoles : une adresse IP, un masque et des protocoles par interface réseau', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.lieu = { points: [], boards: [], lines: [], dmxLines: [], racks: [], netLinks: [], models: [],
      consoles: [{ id: 'k', name: 'MA3', device: 'MA3', ethPorts: 2, protocols: ['artnet', 'manet3'] }],
      devices: [{ id: 'c', name: 'MA3', kind: 'console', ip: '2.0.0.1' }, { id: 'p', name: 'PC', kind: 'pc', ip: '2.0.0.2' }] };
  });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=console]');
  const card = page.locator('#view .ccard .cifaces');
  await expect(card.locator('tbody tr')).toHaveCount(2);
  // interface 1 : l'adresse de l'appareil ; interface 2 : la sienne
  await expect(card.locator('input[data-o=devices][data-f=ip]')).toHaveValue('2.0.0.1');
  const ip2 = card.locator('input[data-iface=e2][data-ifield=ip]'); await ip2.fill('192.168.0.10'); await ip2.press('Tab');
  const m2 = card.locator('input[data-iface=e2][data-ifield=mask]'); await m2.fill('255.255.255.0'); await m2.press('Tab');
  await card.locator('input[data-iface=e1][data-iproto=artnet]').check();
  await card.locator('input[data-iface=e2][data-iproto=manet3]').check();
  expect(await page.evaluate(() => state.d.lieu.devices[0].ifaces)).toEqual({ e1: { protos: ['artnet'] }, e2: { ip: '192.168.0.10', mask: '255.255.255.0', protos: ['manet3'] } });
  // adresse en double avec un autre appareil : signalée
  await page.evaluate(() => { state.d.lieu.devices[1].ip = '192.168.0.10'; });
  expect(await page.evaluate(() => netIssues().get('p') || [])).toContain('ipDup');
  // fiche de l'appareil : la même interface dans le tableau des ports
  await page.click('#view [data-nv=net]'); await page.click('#view [data-devtog=c]');
  await expect(page.locator('#view tr.devsheet input[data-iface=e2][data-ifield=ip]')).toHaveValue('192.168.0.10');
  await expect(page.locator('#view tr.devsheet input[data-iface=e2][data-iproto=manet3]')).toBeChecked();
  // synoptique : les deux adresses dans la boîte
  await page.evaluate(() => { state.synView = 'net'; });
  await page.click('#tabs button[data-v=syno]');
  await expect(page.locator('.nsyn [data-sdev=MA3]')).toContainText('2.0.0.1 / 192.168.0.10');
});

test('projecteurs gradués : voie de gradateur, plage DMX du gradateur, patch, étiquettes du plan', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page, d => {
    d.types.par = { name: 'PAR 64', maker: '', modes: { '': 1 } };
    d.types.svo = { name: 'ADB Svoboda HT 2251', maker: 'ADB', modes: { '': 1 } };
    d.types.led = { name: 'Rush PAR 2 RGBW Zoom', maker: 'Martin', modes: { '9': 9 } };
    const P = d.fixtures.filter(f => f.position === 'P1 Lointain');
    P[0].type = 'par'; P[0].univ = 3; P[0].addr = 101; P[0].nch = 1;
    P[1].type = 'par'; P[1].univ = 3; P[1].addr = 101; P[1].nch = 1;       // deux PAR en parallèle sur la même voie
    P[2].type = 'svo'; P[2].univ = 3; P[2].addr = 105; P[2].nch = 1;
    P[3].type = 'led';
    d.lieu = { points: [], boards: [{ id: 'b', name: 'TGBT', supply: 'tri', amps: 63 }], lines: [], netLinks: [], consoles: [], racks: [],
      dmxLines: [{ id: 'x', name: 'DMX G', src: 'Node', port: 1, universe: 3, dest: 'GRADA1' }, { id: 'y', name: 'DMX A', src: 'Node', port: 2, universe: 1, dest: 'P1 Lointain' }],
      devices: [{ id: 'n', name: 'Node', kind: 'node' }, { id: 'g', name: 'GRADA1', kind: 'dimmer', dimCh: 12, dimSupply: 'tri', dimCtl: 'dmx', dimAmps: 10, dimOut: 'grada' }] };
  });
  await openCfg(page);
  // type deviné : PAR 64 et Svoboda gradués, PAR LED en DMX
  expect(await page.evaluate(() => ['par', 'svo', 'led'].map(typeTrad))).toEqual([true, true, false]);
  // plage du gradateur : univers de sa ligne DMX d'entrée, adresse réglée
  await page.click('#tabs button[data-v=elec]');
  const addr = page.locator('#view .dimtab input[data-f=dimAddr]'); await addr.fill('101'); await addr.press('Tab');
  await expect(page.locator('#view .dimtab')).toContainText('3.101–112');
  // plage réglée : les gradués sont branchés d'après le patch, 101 → voie 1, 105 → voie 5 ; seules ces lignes sont créées, arrivée à leur position
  const F = () => page.evaluate(() => state.d.fixtures.filter(f => f.position === 'P1 Lointain').slice(0, 4).map(f => f.circuit || ''));
  expect(await F()).toEqual(['GRADA1-1', 'GRADA1-1', 'GRADA1-5', '']);
  expect(await page.evaluate(() => state.d.lieu.lines.map(l => [l.name, l.board, l.dest, l.phase].join('|')))).toEqual(['GRADA1-1|GRADA1|P1 Lointain|L1', 'GRADA1-5|GRADA1|P1 Lointain|L2']);
  await expect(page.locator('#view')).toContainText('GRADA1-5');
  // le bouton ne refait rien (déjà branchés)
  await page.click('#tradFrom');
  expect(await page.evaluate(() => state.d.lieu.lines.length)).toBe(2);
  // pas de doublon d'adresse pour deux gradués sur la même voie
  expect(await page.evaluate(() => analyse().dupAddrList.some(x => x.startsWith('3.101')))).toBe(false);
  // la voie 5 change : patch incohérent signalé, puis repatché d'après les voies
  await page.evaluate(() => { dimLine(state.d.lieu.devices[1], 7); state.d.fixtures.filter(f => f.position === 'P1 Lointain')[2].circuit = 'GRADA1-7'; refreshSide(); });
  await expect(page.locator('#alerts')).toContainText('dont le patch n’est pas l’adresse de leur voie');
  await page.click('#tradTo');
  expect(await page.evaluate(() => state.d.fixtures.filter(f => f.position === 'P1 Lointain')[2].addr)).toBe(107);
  // lignes DMX : les gradués n'y vont pas
  await page.evaluate(() => { autoDmx(); });
  expect(await page.evaluate(() => state.d.fixtures.filter(f => f.position === 'P1 Lointain').slice(0, 4).map(f => f.dmxLine || ''))).toEqual(['', '', '', 'DMX A']);
  // plan : sous le Fix ID, la voie de gradateur pour un gradué, la ligne DMX sinon
  await page.click('#tabs button[data-v=plan]');
  await page.selectOption('select[data-pl=l2]', 'dmx');
  const txt = await page.locator('#planPages').textContent();
  expect(txt).toContain('GRADA1 · 1'); expect(txt).toContain('GRADA1 · 7'); expect(txt).toContain('DMX A');
  // inventaire : réglage forcé
  await page.click('#tabs button[data-v=inventory]');
  await page.locator('#view select[data-t=led][data-f=trad]').selectOption('yes');
  expect(await page.evaluate(() => typeTrad('led'))).toBe(true);
});

test('synoptique électrique : câble groupé de voies de gradateur, les projecteurs comptés à l’arrivée', async ({ page }) => {
  await loadSynthetic(page, d => {
    d.types.par = { name: 'PAR 64', maker: '', modes: { '': 1 } };
    d.fixtures.slice(0, 16).forEach((f, i) => { f.type = 'par'; f.univ = 3; f.addr = 1 + i; f.nch = 1; f.position = 'Mur 2.3'; });
    d.lieu = { points: [], boards: [], lines: [], netLinks: [], consoles: [], racks: [], dmxLines: [],
      devices: [{ id: 'g', name: 'GRADA1', kind: 'dimmer', dimCh: 128, dimUniv: 3, dimAddr: 1, dimSupply: 'tri', dimCtl: 'dmx', dimAmps: 10, dimOut: 'grada' }] };
  });
  await openCfg(page);
  await page.evaluate(() => { tradFromPatch(); state.synView = 'elec'; });
  expect(await page.evaluate(() => state.d.lieu.lines.length)).toBe(16);
  await page.click('#tabs button[data-v=syno]');
  const box = page.locator('.syn [data-skey="p:Mur 2.3"]');
  await expect(box).toContainText('16');
  await expect(box).not.toContainText('aucun projecteur');
});

test('synoptique électrique : tirer une ligne d’un onduleur vers une console non alimentée', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page, d => {
    d.lieu = { points: [], lines: [], netLinks: [], dmxLines: [], racks: [], consoles: [{ id: 'k', name: 'MA3', device: 'MA3' }],
      boards: [{ id: 'u', name: 'OND1', kind: 'ups', supply: 'mono', va: 1500, uw: 900 }], devices: [{ id: 'c', name: 'MA3', kind: 'console', power: 400 }] };
  });
  await openCfg(page);
  await page.evaluate(() => { state.synView = 'elec'; });
  await page.click('#tabs button[data-v=syno]');
  const con = page.locator('.syn [data-enode="d:c"]');
  await expect(con).toContainText('non alimenté');
  await page.click('[data-synmode=line]');
  await page.locator('.syn [data-enode="b:u"]').click();
  await con.click();
  const r = await page.evaluate(() => { const L = state.d.lieu, l = L.lines[0]; return [L.lines.length, l.board, L.devices[0].line === l.name]; });
  expect(r).toEqual([1, 'OND1', true]);
  await expect(page.locator('.syn [data-enode="d:c"]')).not.toContainText('non alimenté');
  await expect(page.locator('.syn [data-enode="b:u"]')).toContainText('400');
});

test('3D : Alt + clic sur une perche, hauteur (les projecteurs suivent) et place de son étiquette', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page);
  await openCfg(page);
  await page.evaluate(() => { state.d.fixtures.forEach(f => { f.position = 'P1'; f.y = 2; f.z = 6; }); state.d.fixtures.forEach((f, i) => { f.x = -3 + i * .5; }); state.d.lieu.points = [{ id: 'p1', name: 'P1', kind: 'perche' }]; });
  await page.click('#tabs button[data-v=v3d]');
  await page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene);
  // l'étiquette de la perche, à l'écran
  const at = () => page.evaluate(() => { let m = null; V3.scene.traverse(o => { if (o.isSprite && o.userData.bar === 'P1') m = o; }); const T = window.THREE, p = new T.Vector3(); m.updateMatrixWorld(true); m.getWorldPosition(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height, m.center.x]; });
  let s0 = await at();
  await page.mouse.move(s0[0] - 20, s0[1]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  const menu = page.locator('#rkMenu');
  await expect(menu).toContainText('P1');
  await expect(menu.locator('input[data-bmh]')).toHaveValue('6');
  await menu.locator('input[data-bmh]').fill('7.5'); await menu.locator('input[data-bmh]').press('Enter');
  expect(await page.evaluate(() => [...new Set(state.d.fixtures.map(f => f.z))])).toEqual([7.5]);
  expect(await page.evaluate(() => state.d.lieu.points[0].height)).toBe(7.5);
  await expect(page.locator('#rkMenu input[data-bmh]')).toHaveValue('7.5');
  // étiquette à droite
  await page.locator('#rkMenu [data-bml=r]').click();
  expect(await page.evaluate(() => state.d.lieu.points[0].lbl3)).toBe('r');
  await page.waitForFunction(() => { let c = null; V3.scene.traverse(o => { if (o.isSprite && o.userData.bar === 'P1') c = o.center.x; }); return c === 0; });
  // monter / descendre au pointeur : clic pour poser
  s0 = await at();
  await page.mouse.move(s0[0] + 20, s0[1]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await page.locator('#rkMenu [data-bmax=z]').click();
  const R = await page.evaluate(() => { const r = V3.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, Math.min(r.bottom, innerHeight) - 60]; });
  await page.mouse.move(R[0], R[1]); await page.mouse.move(R[0], R[1] - 60, { steps: 4 }); await page.mouse.down(); await page.mouse.up();
  const z = await page.evaluate(() => state.d.fixtures[0].z);
  expect(z).toBeGreaterThan(7.55);
  // étiquette masquée
  await page.evaluate(() => { state.d.lieu.points[0].lbl3 = 'off'; rackRefresh(); });
  await page.waitForFunction(() => { let n = 0; V3.scene.traverse(o => { if (o.isSprite && o.userData.bar === 'P1') n++; }); return n === 0; });
});

test('perches : la hauteur déplace les projecteurs et le pont ou la perche du MVR qui les porte', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page, d => {
    d.fixtures.forEach((f, i) => { f.position = i < 8 ? 'P1' : i < 16 ? 'P2' : 'Sol'; f.x = -3 + (i % 8); f.y = i < 8 ? 2 : 6; f.z = i < 16 ? 7 : 0.5; f.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, f.x * 1000, f.y * 1000, f.z * 1000]; });
    const tr = (name, x, y, z, grp) => ({ uid: name + x, kind: 'Truss', name, layer: 'Ponts', x, y, z, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, x * 1000, y * 1000, z * 1000], geo: [], ...(grp ? { grp } : {}) });
    // P1 : perche nommée comme dans WYSIWYG ; P2 : un pont en trois éléments groupés, juste au-dessus des projecteurs ; un floater au sol
    d.structures = [tr('Perche: P1', -3, 2, 7.1), tr('Stacco 4m', -6, 6, 7.2, 'g1'), tr('Stacco 4m', -2, 6, 7.2, 'g1'), tr('Stacco 4m', 2, 6, 7.2, 'g1'), tr('Floater', 0, 4, 1)];
    d.lieu = null;
  });
  await openCfg(page);
  expect(await page.evaluate(() => [barStructs('P1').map(o => o.name), barStructs('P2').length, barStructs('Sol').length])).toEqual([['Perche: P1'], 3, 0]);
  // Accroches et charges : la hauteur proposée est celle de la perche ; la changer déplace tout
  await page.click('#tabs button[data-v=rigging]');
  const row = page.locator('#view tr', { has: page.locator('input[data-pf=name][value="P2"]') });
  const h = row.locator('input[data-pf=height]');
  await expect(h).toHaveValue('7');
  await h.fill('8'); await h.press('Tab');
  const st = await page.evaluate(() => ({ fz: [...new Set(state.d.fixtures.filter(f => f.position === 'P2').map(f => f.z))], fm: state.d.fixtures.find(f => f.position === 'P2').m[11], s: state.d.structures.map(o => [o.z, o.m[11]]) }));
  expect(st.fz).toEqual([8]);
  expect(st.fm).toBe(8000);
  expect(st.s).toEqual([[7.1, 7100], [8.2, 8200], [8.2, 8200], [8.2, 8200], [1, 1000]]);
  // plan d'une perche : son pont seulement
  await page.click('#tabs button[data-v=plan]');
  await expect(page.locator('#view .plwarn')).toHaveCount(0);
  await page.evaluate(() => { state.d.structures[1].geo = [{ f: 'perdu.3ds', m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] }]; replan(); render(); });
  await expect(page.locator('#view .plwarn')).toContainText('1 structure(s) sans leur modèle 3D');
  await page.evaluate(() => { state.d.structures[1].geo = []; render(); });
  await page.selectOption('select[data-pl=point]', 'P2');
  await expect(page.locator('#planPages .pst')).toHaveCount(3);
  await page.selectOption('select[data-pl=point]', 'P1');
  await expect(page.locator('#planPages .pst')).toHaveCount(1);
  await page.selectOption('select[data-pl=point]', '');
  await expect(page.locator('#planPages .pst')).toHaveCount(5);
  // la 3D : pas de tube en plus pour une perche portée par une structure du MVR ; Alt + clic sur la structure : le menu de la perche
  await page.click('#tabs button[data-v=v3d]');
  await page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene);
  // l'étiquette de P2 est au bout du pont (de -6,09 à 2,09 m), pas au bout de ses projecteurs (de -3 à 4 m)
  const lx = () => page.evaluate(() => { let p = null; V3.scene.traverse(o => { if (o.isSprite && o.userData.bar === 'P2') p = o; }); return [Math.round(p.position.x * 100) / 100, p.center.x]; });
  expect(await lx()).toEqual([-6.19, 1]);
  await page.evaluate(() => { state.d.lieu.points.find(q => q.name === 'P2').lbl3 = 'r'; rackRefresh(); });
  await page.waitForFunction(() => { let p = null; V3.scene.traverse(o => { if (o.isSprite && o.userData.bar === 'P2') p = o; }); return p && p.center.x === 0; });
  expect(await lx()).toEqual([2.19, 0]);
  const s0 = await page.evaluate(() => { let m = null; V3.scene.traverse(o => { if (o.isMesh && o.userData.st && o.userData.st.name === 'Perche: P1') m = o; }); const T = window.THREE, p = new T.Vector3(); m.getWorldPosition(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height]; });
  await page.mouse.move(s0[0], s0[1]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await expect(page.locator('#rkMenu')).toContainText('P1');
  await page.locator('#rkMenu input[data-bmh]').fill('6'); await page.locator('#rkMenu input[data-bmh]').press('Enter');
  expect(await page.evaluate(() => [state.d.structures[0].z, state.d.fixtures[0].z])).toEqual([6.1, 6]);
});

test('perches : scinder une position (mur) en plusieurs perches, puis déplacer une perche en X, Y et Z', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page, d => {
    // un mur : trois tubes à 2, 4 et 6 m ; six projecteurs par tube
    d.fixtures.slice(0, 18).forEach((f, i) => { f.position = 'Mur'; f.x = -2.5 + (i % 6); f.y = 9; f.z = 2 + 2 * Math.floor(i / 6); f.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, f.x * 1000, f.y * 1000, f.z * 1000]; });
    d.fixtures.slice(18).forEach(f => { f.position = 'Sol'; });
    const tr = (z, i) => ({ uid: 'mur' + i, kind: 'Truss', name: 'Perche: Mur', layer: 'Murs', x: 0, y: 9.05, z: z + .05, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 9050, (z + .05) * 1000], geo: [] });
    d.structures = [tr(2, 0), tr(4, 1), tr(6, 2)];
    d.lieu = null;
  });
  await openCfg(page);
  await page.evaluate(() => { state.d.lieu.lines.push({ id: 'l1', name: 'L1', board: '', dest: 'Mur' }); });
  await page.click('#tabs button[data-v=rigging]');
  await page.click('#view [data-splitpt="Mur"]');
  const dlg = page.locator('#splitDlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('tbody tr')).toHaveCount(3);
  await expect(dlg.locator('[data-spok]')).toHaveText('Scinder en 3');
  // par proximité : à 1,5 m, trois perches (tubes à 2 m l'un de l'autre) ; à 2,5 m, le mur reste d'un seul tenant
  await dlg.locator('input[value=near]').check();
  await expect(dlg.locator('tbody tr')).toHaveCount(3);
  await dlg.locator('input[data-spd]').fill('2.5'); await dlg.locator('input[data-spd]').press('Tab');
  await expect(dlg.locator('tbody tr')).toHaveCount(1);
  await dlg.locator('input[value=z]').check();
  await dlg.locator('input[data-spn="0"]').fill('Mur haut');
  await dlg.locator('[data-spok]').click();
  await expect(dlg).toHaveCount(0);
  const r = await page.evaluate(() => {
    const d = state.d, by = {}; d.fixtures.filter(f => f.position.startsWith('Mur')).forEach(f => { by[f.position] = by[f.position] || new Set(); by[f.position].add(f.z); });
    return { pos: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, [...v]])), st: d.structures.map(o => o.bar), pts: d.lieu.points.map(p => p.name).filter(n => n.startsWith('Mur')).sort(), line: d.lieu.lines.find(l => l.id === 'l1').dest };
  });
  expect(r.pos).toEqual({ 'Mur haut': [6], 'Mur 2': [4], 'Mur 3': [2] });
  expect(r.st).toEqual(['Mur 3', 'Mur 2', 'Mur haut']);
  expect(r.pts).toEqual(['Mur 2', 'Mur 3', 'Mur haut']);
  expect(r.line).toBe('Mur haut');
  // déplacer « Mur 2 » en X, Y, Z : projecteurs et sa perche du MVR, pas les autres
  await page.evaluate(() => { barSetPos('Mur 2', { x: 1, y: 7, z: 4.5 }); });
  const m = await page.evaluate(() => { const d = state.d, f = d.fixtures.filter(q => q.position === 'Mur 2'); return { c: barXY('Mur 2'), z: barZ('Mur 2'), s: d.structures.map(o => [o.x, o.y, o.z, o.m[9], o.m[10], o.m[11]]) }; });
  expect(m.c).toEqual([1, 7]); expect(m.z).toBe(4.5);
  expect(m.s).toEqual([[0, 9.05, 2.05, 0, 9050, 2050], [1, 7.05, 4.55, 1000, 7050, 4550], [0, 9.05, 6.05, 0, 9050, 6050]]);
  // plan : Alt + clic sur un projecteur de « Mur haut » (au-dessus de « Mur 3 » vu de dessus) → son menu ; X tapé
  await page.click('#tabs button[data-v=plan]');
  await page.waitForTimeout(600);
  const uid3 = await page.evaluate(() => state.d.fixtures.find(f => f.position === 'Mur haut').uid);
  const fx = page.locator(`#planPages .pfx[data-k="f:${uid3}"]`); await fx.scrollIntoViewIfNeeded();
  const b = await fx.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  // Alt + clic sur un projecteur : sa fiche ; sa perche depuis la fiche
  await expect(page.locator('#bdDlg')).toContainText('Projecteur');
  await page.locator('#bdDlg [data-fxpipe]').click();
  await expect(page.locator('#rkMenu')).toContainText('Mur haut');
  await page.locator('#rkMenu input[data-bmp=x]').fill('-2'); await page.locator('#rkMenu input[data-bmp=x]').press('Enter');
  expect(await page.evaluate(() => [barXY('Mur haut')[0], state.d.structures[2].x])).toEqual([-2, -2]);
  // plan : déplacer sur Y au pointeur, clic pour poser
  await page.locator('#rkMenu [data-bmax=y]').click();
  const y0 = await page.evaluate(() => barXY('Mur haut')[1]);
  await page.mouse.move(700, 500); await page.mouse.move(700, 440, { steps: 4 }); await page.mouse.down(); await page.mouse.up();
  const y1 = await page.evaluate(() => [barXY('Mur haut')[1], state.d.structures[2].y]);
  expect(y1[0]).not.toBe(y0);
  expect(Math.abs(y1[1] - (y1[0] + .05))).toBeLessThan(.011);
});

test('bibliothèque de la communauté : ajouter des définitions partagées, partager les siennes (proposition GitHub)', async ({ page }) => {
  await page.route('**/library/index.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: 1, items: [
    { cat: 'model', file: 'library/models/netgear-gs108.json', name: 'GS108', maker: 'Netgear', kind: 'switch', eth: 8, power: 5, author: 'Zoé' },
    { cat: 'model', file: 'library/models/x.json', name: 'Node 8', maker: 'Acme', kind: 'node', eth: 1, dmxOut: 8, ru: 1 },
    { cat: 'rack', file: 'library/racks/r.json', name: 'Flight 12U', units: 12, w: .6, dp: .8 },
    { cat: 'console', file: 'library/consoles/c.json', name: 'MA3 light + PU XL', model: 'ma3light', params: 16384, ext: 'puxl', extCount: 1, extParams: 16384, ethPorts: 3, protocols: ['artnet', 'manet3'] },
  ] }) }));
  await loadSynthetic(page, d => { d.lieu = { points: [], boards: [], lines: [], netLinks: [], dmxLines: [], consoles: [], racks: [], devices: [], models: [{ id: 'm1', name: 'Mon switch', maker: 'TP-Link', kind: 'switch', eth: 16, poe: 8, managed: true, ru: 1, notes: 'régie' }] }; });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=models]');
  // recevoir
  await page.click('#view [data-libopen=model]');
  const dlg = page.locator('#libDlg');
  await expect(dlg.locator('tbody tr')).toHaveCount(2);
  await expect(dlg).toContainText('Zoé');
  await dlg.locator('[data-lq]').fill('acme');
  await expect(dlg.locator('tbody tr')).toHaveCount(1);
  await dlg.locator('[data-ladd]').click();
  await expect(dlg).toContainText('« Node 8 » ajouté au dossier.');
  await expect(dlg.locator('[data-ladd]')).toHaveText('Mettre à jour');
  await dlg.locator('[data-lcat=rack]').click(); await dlg.locator('[data-lq]').fill('');
  await dlg.locator('[data-ladd]').click();
  await dlg.locator('[data-lcat=console]').click();
  await dlg.locator('[data-ladd]').click();
  const L = await page.evaluate(() => { const L = state.d.lieu; return { m: L.models.find(m => m.name === 'Node 8'), r: L.racks[0], c: L.consoles[0] }; });
  expect([L.m.kind, L.m.dmxOut, L.m.ru, L.m.maker]).toEqual(['node', 8, 1, 'Acme']);
  expect([L.r.name, L.r.units, L.r.w, L.r.dp]).toEqual(['Flight 12U', 12, .6, .8]);
  expect([L.c.name, L.c.model, L.c.params, L.c.ext, L.c.ethPorts, L.c.protocols]).toEqual(['MA3 light + PU XL', 'ma3light', 16384, 'puxl', 3, ['artnet', 'manet3']]);
  await dlg.locator('[data-libx]').click();
  // partager : GitHub s'ouvre sur un nouveau fichier du dépôt, prérempli
  await page.evaluate(() => { window.__open = []; window.open = u => { window.__open.push(u); return null; }; });
  await page.click('#view [data-libshare="model:m1"]');
  const sd = page.locator('#libDlg');
  await expect(sd).toContainText('library/models/tp-link-mon-switch.json');
  await sd.locator('[data-lsf=name]').fill('TL-SG2218');
  await sd.locator('[data-lsf=author]').fill('Martin');
  await expect(sd).toContainText('library/models/tp-link-tl-sg2218.json');
  await sd.locator('[data-lsgo]').click();
  const u = new URL(await page.evaluate(() => window.__open[0]));
  expect(u.origin + u.pathname).toBe('https://github.com/mart1ver/OPlanFeu/new/main/library/models');
  expect(u.searchParams.get('filename')).toBe('tp-link-tl-sg2218.json');
  expect(JSON.parse(u.searchParams.get('value'))).toEqual({ oplanfeu: 1, cat: 'model', name: 'TL-SG2218', maker: 'TP-Link', kind: 'switch', managed: true, ru: 1, eth: 16, poe: 8, notes: 'régie', author: 'Martin' });
  // l'auteur est retenu pour la prochaine fois
  await sd.locator('[data-libx]').click();
  await page.click('#view [data-libshare="model:m1"]');
  await expect(page.locator('#libDlg [data-lsf=author]')).toHaveValue('Martin');
  await page.locator('#libDlg [data-libx]').click();
  // tout partager : un seul fichier « lot » ; ce qui est déjà dans la bibliothèque est décoché
  await page.evaluate(() => { state.d.lieu.models.push({ id: 'm2', name: 'GS108', maker: 'Netgear', kind: 'switch', eth: 8 }); render(); });
  await page.click('#view [data-libshareall]');
  const ad = page.locator('#libDlg');
  await expect(ad.locator('.lball label')).toHaveCount(5);
  await expect(ad.locator('.lball input:checked')).toHaveCount(1);   // les définitions venues de la bibliothèque sont décochées
  await expect(ad.locator('.lball')).toContainText('déjà dans la bibliothèque');
  await expect(ad.locator('[data-lsgo]')).toHaveText('Proposer 1 définition(s) sur GitHub…');
  await ad.locator('.lball label', { hasText: 'Flight 12U' }).locator('input').check();
  await expect(ad.locator('[data-lsgo]')).toHaveText('Proposer 2 définition(s) sur GitHub…');
  await ad.locator('[data-lsgo]').click();
  const u2 = new URL(await page.evaluate(() => window.__open[1]));
  expect(u2.pathname).toBe('/mart1ver/OPlanFeu/new/main/library/packs');
  expect(u2.searchParams.get('filename')).toMatch(/^martin-\d{4}-\d\d-\d\d\.json$/);
  const pk = JSON.parse(u2.searchParams.get('value'));
  expect([pk.cat, pk.author, pk.items.map(e => e.cat + ':' + e.name)]).toEqual(['pack', 'Martin', ['model:Mon switch', 'rack:Flight 12U']]);
});

test('perches : déplacer une seule perche d’une position (sa structure du MVR et ses projecteurs), en 3D et sur le plan', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page, d => {
    // « Mur » : trois tubes (structures « Perche: Mur ») à 2, 4 et 6 m, six projecteurs chacun
    d.fixtures.slice(0, 18).forEach((f, i) => { f.position = 'Mur'; f.x = -2.5 + (i % 6); f.y = 9; f.z = 2 + 2 * Math.floor(i / 6); f.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, f.x * 1000, f.y * 1000, f.z * 1000]; });
    d.fixtures.slice(18).forEach(f => { f.position = 'Sol'; f.y = 2; f.z = .5; });
    const tr = (z, i) => ({ uid: 'mur' + i, kind: 'Truss', name: 'Perche: Mur', layer: 'Murs', x: 0, y: 9.05, z: z + .05, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 9050, (z + .05) * 1000], geo: [] });
    d.structures = [tr(2, 0), tr(4, 1), tr(6, 2)];
    d.lieu = null;
  });
  await openCfg(page);
  expect(await page.evaluate(() => barPipes('Mur').map(p => [p.sts.map(o => o.uid).join(), p.fx.length]))).toEqual([['mur2', 6], ['mur1', 6], ['mur0', 6]]);
  // 3D : Alt + clic sur un projecteur du tube du haut → le menu de cette perche seulement
  await page.click('#tabs button[data-v=v3d]');
  await page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene);
  const s0 = await page.evaluate(() => { const f = state.d.fixtures.find(q => q.position === 'Mur' && q.z === 6); let m = null; V3.scene.traverse(o => { if (o.isMesh && o.userData.f === f) m = m || o; }); const T = window.THREE, p = new T.Vector3(); m.getWorldPosition(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height]; });
  await page.mouse.move(s0[0], s0[1]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await expect(page.locator('#bdDlg [data-fxpipe]')).toHaveText('Sa perche « Mur »…');
  await page.locator('#bdDlg [data-fxpipe]').click();
  const menu = page.locator('#rkMenu');
  await expect(menu).toContainText('Perche 1 / 3 — Mur');
  await expect(menu.locator('input[data-ppp=z]')).toHaveValue('6');
  await menu.locator('input[data-ppp=z]').fill('6.5'); await menu.locator('input[data-ppp=z]').press('Enter');
  const z = await page.evaluate(() => ({ f: [...new Set(state.d.fixtures.filter(q => q.position === 'Mur').map(q => q.z))].sort(), s: state.d.structures.map(o => o.z) }));
  expect(z.f).toEqual([2, 4, 6.5]);
  expect(z.s).toEqual([2.05, 4.05, 6.55]);
  // sans ses projecteurs : seule la structure bouge (réglage retenu)
  await page.locator('#rkMenu [data-bmfx]').uncheck();
  await expect(page.locator('#rkMenu')).toContainText('Seule la structure de cette perche bouge.');
  await page.locator('#rkMenu input[data-ppp=z]').fill('7.05'); await page.locator('#rkMenu input[data-ppp=z]').press('Enter');
  const z2 = await page.evaluate(() => ({ f: [...new Set(state.d.fixtures.filter(q => q.position === 'Mur').map(q => q.z))].sort(), s: state.d.structures.map(o => o.z), k: store.get('barWithFx') }));
  expect(z2).toEqual({ f: [2, 4, 6.5], s: [2.05, 4.05, 7.05], k: false });
  await page.locator('#rkMenu [data-bmfx]').check();
  // « Toute la position » : le menu de la position entière
  await page.locator('#rkMenu [data-ppbar]').click();
  await expect(page.locator('#rkMenu')).not.toContainText('Perche 1 / 3');
  await expect(page.locator('#rkMenu [data-bmsplit]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  // plan (vu de face) : Alt + clic sur la structure du tube du bas → déplacer en X
  await page.click('#tabs button[data-v=plan]');
  await page.click('[data-pvbase=front]');
  await page.waitForTimeout(600);
  const st = page.locator('#planPages .pst[data-k="s:mur0"]'); await st.scrollIntoViewIfNeeded();
  const b = await st.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await expect(page.locator('#rkMenu')).toContainText('Perche 3 / 3 — Mur');
  await page.locator('#rkMenu input[data-ppp=x]').fill('1.5'); await page.locator('#rkMenu input[data-ppp=x]').press('Enter');
  const x = await page.evaluate(() => ({ low: state.d.fixtures.filter(q => q.position === 'Mur' && q.z === 2).map(q => q.x), mid: state.d.fixtures.filter(q => q.position === 'Mur' && q.z === 4).map(q => q.x), s: state.d.structures.map(o => o.x) }));
  expect(x.low).toEqual([-1, 0, 1, 2, 3, 4]);
  expect(x.mid).toEqual([-2.5, -1.5, -.5, .5, 1.5, 2.5]);
  expect(x.s).toEqual([1.5, 0, 0]);
});

test('baies sur le plan feu : position X Y Z, rotation, dessin à la couleur de la baie, masquable', async ({ page }) => {
  await loadSynthetic(page);
  await openCfg(page);
  await page.evaluate(() => { state.d.fixtures.forEach((f, i) => { f.x = -4 + (i % 8); f.y = i < 8 ? 3 : 0; f.z = 6; }); state.d.lieu.racks = [{ id: 'r1', name: 'Baie régie', units: 12 }]; });
  await page.click('#tabs button[data-v=net]');
  await page.click('#view .subtabs button[data-nv=racks]');
  for (const [f, v] of [['x', '0'], ['y', '-6'], ['rz', '180']]) { const i = page.locator(`#view input[data-o=racks][data-f=${f}]`); await i.fill(v); await i.press('Tab'); }
  expect(await page.evaluate(() => { const r = state.d.lieu.racks[0]; return [r.x, r.y, r.rz, rackPlaced(r)]; })).toEqual([0, -6, 180, true]);
  await page.click('#tabs button[data-v=plan]');
  const g = page.locator('#planPages g.prk[data-rack=r1]').first();
  await expect(g).toContainText('Baie régie');
  // façade (vue de dessus) côté plateau : la baie tournée de 180° regarde vers +y
  const c = await page.evaluate(() => rackCorners(state.d.lieu.racks[0]).slice(0, 2).map(p => Math.round(p[1] * 10) / 10));
  expect(c).toEqual([-5.6, -5.6]);
  // case « Baies » des éléments affichés
  await page.locator('#view input[data-pl=racks]').uncheck();
  await expect(page.locator('#planPages g.prk')).toHaveCount(0);
});

test('baies : placer et tourner sur le plan ; pas de déplacement par simple glisser (plan et 3D)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page);
  await openCfg(page);
  await page.evaluate(() => { state.d.fixtures.forEach((f, i) => { f.x = -4 + (i % 8); f.y = i < 8 ? 3 : 0; f.z = 6; }); state.d.lieu.racks = [{ id: 'r1', name: 'Baie régie', units: 12 }]; });
  await page.click('#tabs button[data-v=plan]');
  // placer : au milieu des projecteurs, devant
  await page.click('#view [data-rkplace=r1]');
  expect(await page.evaluate(() => { const r = state.d.lieu.racks[0]; return [r.x, r.y]; })).toEqual([-0.5, -1.5]);
  await page.waitForTimeout(800);
  // glisser sur le plan : la baie ne bouge pas
  const g = page.locator('#planPages g.prk').first(); await g.scrollIntoViewIfNeeded(); const b = await g.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2 - 60, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(() => { const q = state.d.lieu.racks[0]; return [q.x, q.y]; })).toEqual([-0.5, -1.5]);
  // clic droit : quart de tour
  await page.locator('#planPages g.prk').first().click({ button: 'right' });
  expect(await page.evaluate(() => state.d.lieu.racks[0].rz)).toBe(90);
  // 3D : glisser sur la baie fait tourner la caméra, pas la baie
  await page.click('#tabs button[data-v=v3d]');
  await page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene);
  const s0 = await page.evaluate(() => { let m = null; V3.scene.traverse(o => { if (o.userData && o.userData.rack) m = o; }); const T = window.THREE, p = new T.Vector3(); m.getWorldPosition(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height]; });
  // info-bulle : le nom et un cadenas ouvert
  await page.mouse.move(s0[0], s0[1]); await page.mouse.move(s0[0] + 1, s0[1] + 1);
  await expect(page.locator('.v3tip')).toHaveText('🔓 Baie régie');
  await page.mouse.move(s0[0], s0[1]); await page.mouse.down(); await page.mouse.move(s0[0] + 60, s0[1] + 10, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(() => { const q = state.d.lieu.racks[0]; return [q.x, q.y]; })).toEqual([-0.5, -1.5]);
});

test('baies : menu Alt + clic (position chiffrée, déplacer sur un axe, tourner, verrouiller) sur le plan et en 3D', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await loadSynthetic(page);
  await openCfg(page);
  await page.evaluate(() => { state.d.fixtures.forEach((f, i) => { f.x = -4 + (i % 8); f.y = i < 8 ? 3 : 0; f.z = 6; }); state.d.lieu.racks = [{ id: 'r1', name: 'Baie régie', units: 12, x: 0, y: -2, z: 0 }]; });
  await page.click('#tabs button[data-v=plan]');
  await page.waitForTimeout(800);
  const g = page.locator('#planPages g.prk').first(); await g.scrollIntoViewIfNeeded();
  let b = await g.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  const menu = page.locator('#rkMenu');
  await expect(menu).toBeVisible();
  // position chiffrée
  await menu.locator('input[data-rkm=y]').fill('-3'); await menu.locator('input[data-rkm=y]').press('Tab');
  expect(await page.evaluate(() => state.d.lieu.racks[0].y)).toBe(-3);
  // déplacer en X seulement : la baie suit le pointeur le long de X, Y ne bouge pas
  await page.locator('#rkMenu [data-rkax=x]').click();
  const k = await page.evaluate(() => { const s = document.querySelector('#planPages svg'); return s.getBoundingClientRect().width / +s.dataset.pw * +s.dataset.k; });
  await page.mouse.move(600, 500); await page.mouse.move(600 + 2 * k, 500 - 3 * k, { steps: 5 }); await page.mouse.down(); await page.mouse.up();
  let r = await page.evaluate(() => { const q = state.d.lieu.racks[0]; return [q.x, q.y]; });
  expect(Math.abs(r[0] - 2)).toBeLessThan(.05); expect(r[1]).toBe(-3);
  // verrouiller : plus de glisser
  b = await page.locator('#planPages g.prk').first().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await page.locator('#rkMenu [data-rklock]').click();
  expect(await page.evaluate(() => state.d.lieu.racks[0].locked)).toBe(true);
  await expect(page.locator('#rkMenu [data-rkax=x]')).toBeDisabled();
  await page.keyboard.press('Escape');
  b = await page.locator('#planPages g.prk').first().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 100, { steps: 5 }); await page.mouse.up();
  r = await page.evaluate(() => { const q = state.d.lieu.racks[0]; return [q.x, q.y]; });
  expect(Math.abs(r[0] - 2)).toBeLessThan(.05);
  // 3D : Alt + clic ouvre le même menu ; déverrouiller, déplacer en Z
  await page.click('#tabs button[data-v=v3d]');
  await page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene);
  const s0 = await page.evaluate(() => { let m = null; V3.scene.traverse(o => { if (o.userData && o.userData.rack) m = o; }); const T = window.THREE, p = new T.Vector3(); m.getWorldPosition(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height]; });
  await page.mouse.move(s0[0], s0[1]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt');
  await expect(page.locator('#rkMenu')).toBeVisible();
  await page.locator('#rkMenu [data-rklock]').click();
  await page.locator('#rkMenu [data-rkax=z]').click();
  await page.mouse.move(s0[0], s0[1]); await page.mouse.move(s0[0], s0[1] - 80, { steps: 5 }); await page.mouse.down(); await page.mouse.up();
  r = await page.evaluate(() => { const q = state.d.lieu.racks[0]; return [q.x, q.z, q.locked]; });
  expect(Math.abs(r[0] - 2)).toBeLessThan(.05); expect(r[1]).toBeGreaterThan(.1); expect(r[2]).toBe(false);
});

test('types et inventaire : renommer un type (il change partout)', async ({ page }) => {
  await loadSynthetic(page);
  await page.click('#tabs button[data-v=inventory]');
  const k = await page.evaluate(() => Object.keys(state.d.types)[0]);
  const inp = page.locator(`#view input.tyname[data-t="${k}"]`).first();
  await inp.fill('Ma découpe'); await inp.press('Enter'); await inp.blur();
  await expect.poll(() => page.evaluate(k => state.d.types[k].name, k)).toBe('Ma découpe');
  // vide : refusé, le nom reste
  const inp2 = page.locator(`#view input.tyname[data-t="${k}"]`).first();
  await inp2.fill(''); await inp2.blur();
  expect(await page.evaluate(k => state.d.types[k].name, k)).toBe('Ma découpe');
  await page.click('#tabs button[data-v=fixtures]');
  await expect(page.locator('#view tbody')).toContainText('Ma découpe');
});
