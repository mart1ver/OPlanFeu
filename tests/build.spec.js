// Construire un show à partir de zéro : structures et objets générés, accroche, focus, import d'un autre show, export MVR
const { test, expect, loadSynthetic, openCfg } = require('./helpers');
const fs = require('fs');

// position à l'écran d'un objet de la scène 3D (premier objet qui répond au test)
const scr = (page, fn) => page.evaluate(src => { const f = new Function('o', 'return ' + src); let m = null; V3.scene.traverse(o => { if (!m && f(o)) m = o; }); if (!m) return null;
  const T = window.THREE, b = new T.Box3().setFromObject(m), p = new T.Vector3(); b.getCenter(p); p.project(V3.cam); const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + (p.x + 1) / 2 * R.width, R.top + (1 - p.y) / 2 * R.height]; }, fn);
const altClick = async (page, p) => { await page.mouse.move(p[0], p[1]); await page.keyboard.down('Alt'); await page.mouse.down(); await page.mouse.up(); await page.keyboard.up('Alt'); };
const v3ready = page => page.waitForFunction(() => typeof V3 !== 'undefined' && V3.running && V3.scene && state.tab === 'v3d');

test('nouveau show : ajouter un pont, l’allonger, y accrocher des projecteurs, poser un objet en cliquant', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.click('#tabs button[data-v=shows]').catch(() => {});
  await page.click('[data-sh=new]');
  await page.locator('#bdDlg [data-ns=titre]').fill('Concert');
  await page.click('#bdDlg [data-nsok]');
  await page.waitForFunction(() => state.d && state.d.meta.titre === 'Concert' && state.tab === 'v3d');
  await v3ready(page);
  // un pont carré de 6 m à 6 m de haut, en Y = 2
  await page.click('[data-bdadd]');
  await page.locator('#bdDlg [data-ad=l]').fill('6');
  await page.locator('#bdDlg [data-ad=y]').fill('2');
  await page.click('#bdDlg [data-adok]');
  await expect.poll(() => page.evaluate(() => state.d.structures.map(o => [o.kind, o.name, o.geo[0].f, o.z]))).toEqual([['Truss', 'Pont carré 30 1', 'gen:box30:6000:290:290', 6]]);
  await v3ready(page); await page.waitForTimeout(400);
  // Alt + clic sur le pont : son menu ; longueur 8 m, rotation 90°
  await altClick(page, await scr(page, "o.isMesh && o.userData.st && o.userData.st.kind === 'Truss'"));
  const menu = page.locator('#rkMenu');
  await expect(menu.locator('[data-obn]')).toHaveValue('Pont carré 30 1');
  await menu.locator('[data-obg=l]').fill('8'); await menu.locator('[data-obg=l]').press('Enter');
  await expect.poll(() => page.evaluate(() => state.d.structures[0].geo[0].f)).toBe('gen:box30:8000:290:290');
  await page.locator('#rkMenu [data-obrz]').fill('90'); await page.locator('#rkMenu [data-obrz]').press('Enter');
  expect(await page.evaluate(() => state.d.structures[0].m.slice(0, 2).map(v => Math.round(v)))).toEqual([0, 1]);
  await page.locator('#rkMenu [data-obrz]').fill('0'); await page.locator('#rkMenu [data-obrz]').press('Enter');
  // accrocher 4 PAR génériques
  await page.locator('#rkMenu [data-obhang]').click();
  const hd = page.locator('#bdDlg');
  await hd.locator('[data-hg=type]').selectOption('fam:par');
  await hd.locator('[data-hg=n]').fill('4');
  await hd.locator('[data-hg=position]').fill('Pont face');
  await hd.locator('[data-hgok]').click();
  await expect(hd).toHaveCount(0);
  const fx = await page.evaluate(() => state.d.fixtures.map(f => [f.fid, f.position, f.x, f.y, f.z, state.d.types[f.type].name]));
  expect(fx).toEqual([['1', 'Pont face', -3.7, 1.879, 5.855, 'PAR (générique)'], ['2', 'Pont face', -1.233, 1.879, 5.855, 'PAR (générique)'], ['3', 'Pont face', 1.233, 1.879, 5.855, 'PAR (générique)'], ['4', 'Pont face', 3.7, 1.879, 5.855, 'PAR (générique)']]);
  expect(await page.evaluate(() => [state.d.structures[0].bar, barStructs('Pont face').length, state.d.lieu.points.some(p => p.name === 'Pont face')])).toEqual(['Pont face', 1, true]);
  // poser un praticable en cliquant dans la 3D
  await v3ready(page); await page.waitForTimeout(400);
  await page.click('[data-bdadd]');
  await page.locator('#bdDlg [data-addt=riser]').click();
  await page.locator('#bdDlg [data-adclick]').click();
  await expect(page.locator('#v3build')).toContainText('Poser : Praticable');
  const R = await page.evaluate(() => { const r = V3.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, Math.min(r.bottom, innerHeight) - 80]; });
  await page.mouse.click(R[0], R[1]);
  await expect.poll(() => page.evaluate(() => state.d.structures.filter(o => o.gen && o.gen.type === 'riser').length)).toBe(1);
  const rs = await page.evaluate(() => { const o = state.d.structures.find(q => q.gen.type === 'riser'); return [o.z, Number.isFinite(o.x), Number.isFinite(o.y), o.kind]; });
  expect(rs).toEqual([0, true, true, 'SceneObject']);
  await expect(page.locator('#v3build')).toBeHidden();
});

test('focus : points de focus, choisir des projecteurs puis cliquer leur cible ; la cible bouge, ils suivent', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Focus' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const o = stAdd('pipe', { l: 6000, y: 3 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:decoupe'); hangFixtures(o, { type: k, n: 3, position: 'Perche 1' });
    const k2 = await hangTypeKey('fam:lyre'); hangFixtures(o, { type: k2, n: 2, position: 'Perche 1', step: 1, top: true });
    focusAdd({ name: 'Centre', x: 0, y: 0, z: 0 });
    state.tab = 'v3d'; render();
  });
  await v3ready(page); await page.waitForTimeout(600);
  // mode focus : Ctrl + clic sur un projecteur = toute la perche ; puis clic sur le point de focus
  await page.click('[data-bdfocus]');
  await expect(page.locator('#v3build')).toContainText('Cliquez des projecteurs');
  await page.evaluate(() => V3.setView('top')); await page.waitForTimeout(300);
  const p1 = await scr(page, "o.isMesh && o.userData.f && o.userData.f.fid === '2'");
  await page.keyboard.down('Control'); await page.mouse.click(p1[0], p1[1]); await page.keyboard.up('Control');
  await expect(page.locator('#v3build')).toContainText('5 projecteur(s) choisi(s)');
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  await page.mouse.click(...(await scr(page, "o.isMesh && o.userData.st && o.userData.st.kind === 'FocusPoint'")));
  await expect.poll(() => page.evaluate(() => state.d.fixtures.filter(f => f.focus).length)).toBe(5);
  const a = await page.evaluate(() => state.d.fixtures.map(f => { const m = f.m, d = [0 - f.x, 0 - f.y, 0 - f.z], n = Math.hypot(...d); return [f.purpose, isMover(f) ? 'lyre' : 'fixe', Math.round((-m[6] * d[0] - m[7] * d[1] - m[8] * d[2]) / n * 1000) / 1000, m.slice(0, 9).join() === '1,0,0,0,1,0,0,0,1' || m.slice(0, 9).join() === '1,0,0,0,-1,0,0,0,-1']; }));
  // les découpes sont tournées vers le centre (axe -Z sur la cible) ; les lyres gardent leur corps
  expect(a).toEqual([['Centre', 'fixe', 1, false], ['Centre', 'fixe', 1, false], ['Centre', 'fixe', 1, false], ['Centre', 'lyre', expect.any(Number), true], ['Centre', 'lyre', expect.any(Number), true]]);
  // la cible bouge (plan, Alt + clic sur le point de focus) : les découpes suivent
  await page.click('[data-bdend]');
  await page.click('#tabs button[data-v=plan]'); await page.waitForTimeout(800);
  const fp = page.locator('#planPages .pfp circle').first(); await fp.scrollIntoViewIfNeeded(); const b = await fp.boundingBox();
  await altClick(page, [b.x + b.width / 2, b.y + b.height / 2]);
  await expect(page.locator('#rkMenu')).toContainText('5 projecteur(s) visent ici');
  await page.locator('#rkMenu [data-obp=x]').fill('2'); await page.locator('#rkMenu [data-obp=x]').press('Enter');
  const a2 = await page.evaluate(() => state.d.fixtures.filter(f => !isMover(f)).map(f => { const m = f.m, d = [2 - f.x, 0 - f.y, 0 - f.z], n = Math.hypot(...d); return Math.round((-m[6] * d[0] - m[7] * d[1] - m[8] * d[2]) / n * 1000) / 1000; }));
  expect(a2).toEqual([1, 1, 1]);
  // effacer le focus d'un projecteur
  await page.evaluate(() => { setFocus([state.d.fixtures[0]], null); });
  expect(await page.evaluate(() => [state.d.fixtures[0].focus, state.d.fixtures[0].purpose])).toEqual([undefined, '']);
});

test('nouveau show depuis la salle d’un autre, importer une position (projecteurs, types, pont, point d’accroche) ; export MVR et retour', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  // un show enregistré : trois perches du dossier de test, un pont du MVR qui porte « P1 Lointain », un décor
  await loadSynthetic(page, d => {
    d.structures = [{ uid: 'st1', kind: 'Truss', name: 'Perche: P1 Lointain', layer: 'Ponts', x: 0, y: 6, z: 7, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 6000, 7000], geo: [] },
      { uid: 'st2', kind: 'SceneObject', name: 'Mur du fond', layer: 'Décor', x: 0, y: 9, z: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 9000, 0], geo: [] }];
  });
  await openCfg(page);
  const src = await page.evaluate(async () => { await saveDossier(state.d); return { id: state.d.meta.id, titre: state.d.meta.titre, n: state.d.fixtures.filter(f => f.position === 'P1 Lointain').length }; });
  await page.click('#tabs button[data-v=shows]');
  await page.click('[data-sh=new]');
  await page.locator('#bdDlg [data-ns=from]').selectOption(src.id);
  await page.click('#bdDlg [data-nsok]');
  await page.waitForFunction(() => state.d && state.d.meta.titre === 'Nouveau show');
  expect(await page.evaluate(() => [state.d.fixtures.length, state.d.structures.map(o => o.name)])).toEqual([0, ['Perche: P1 Lointain', 'Mur du fond']]);
  await v3ready(page);
  // importer la position « P1 Lointain » de l'autre show
  await page.click('[data-bdimport]');
  const im = page.locator('#bdDlg');
  await im.locator('[data-imfrom]').selectOption(src.id);
  await im.locator('[data-imk="p:P1 Lointain"]').check();
  await im.locator('[data-imok]').click();
  await expect(im).toHaveCount(0);
  const r = await page.evaluate(() => ({ n: state.d.fixtures.length, pos: [...new Set(state.d.fixtures.map(f => f.position))], types: Object.keys(state.d.types).length > 0, st: state.d.structures.map(o => [o.name, o.bar || '']), pt: state.d.lieu.points.some(p => p.name === 'P1 Lointain') }));
  expect(r).toEqual({ n: src.n, pos: ['P1 Lointain'], types: true, st: [['Perche: P1 Lointain', ''], ['Mur du fond', ''], ['Perche: P1 Lointain', 'P1 Lointain']], pt: true });
  // export MVR puis retour : structures générées (en .3ds) et points de focus
  await page.evaluate(async () => { const o = stAdd('tri30', { l: 4000, y: 1 }); await ensurePlanGeo(); const fp = focusAdd({ name: 'DS', x: 0, y: -1, z: 0 }); hangFixtures(o, { type: state.d.fixtures[0].type, n: 2, position: 'Pont' }); setFocus(state.d.fixtures.filter(f => f.position === 'Pont'), { focus: fp.uid }); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportMVR())]);
  const file = test.info().outputPath('show.mvr'); await dl.saveAs(file);
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => state.d && state.d.meta.source === 'show.mvr');
  const back = await page.evaluate(() => ({ tri: state.d.structures.filter(o => /oplanfeu_tri30_4000/.test((o.geo[0] || {}).f || '')).length, fp: focusPts().map(o => o.name), pont: state.d.fixtures.filter(f => f.position === 'Pont').map(f => [f.purpose, !!f.focus]), meshes: Object.keys(state.d.meshes).filter(k => /^oplanfeu_/.test(k)).length }));
  expect(back).toEqual({ tri: 1, fp: ['DS'], pont: [['DS', true], ['DS', true]], meshes: 1 });
  await page.click('#tabs button[data-v=v3d]'); await v3ready(page);
  expect(await page.evaluate(() => V3.meshes.has(state.d.structures.find(o => /oplanfeu_tri30/.test((o.geo[0] || {}).f || '')).geo[0].f))).toBe(true);
});

test('accrocher sur un pont carré ou triangle : lisse avant, arrière (ou jardin / cour) ou centre', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Lisses' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const bx = stAdd('box30', { l: 4000, y: 2, z: 5 }), tr = stAdd('tri30', { l: 4000, y: 4, z: 5 }), sd = stAdd('box30', { l: 4000, x: 3, z: 5, rz: 90 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:decoupe'), y = (o, Q) => hangFixtures(o, { type: k, n: 1, ...Q })[0];
    const F = stFrame(bx);
    return { chord: +F.chord.toFixed(3), f: y(bx, { position: 'A', chord: 'f' }).y, b: y(bx, { position: 'B', chord: 'b' }).y, c: y(bx, { position: 'C', chord: 'c' }).y,
      triTop: y(tr, { position: 'D', chord: 'f', top: true }).y, triUnder: y(tr, { position: 'E', chord: 'b' }).y, jardin: y(sd, { position: 'F', chord: 'f' }).x };
  });
  expect(r).toEqual({ chord: .121, f: 1.879, b: 2.121, c: 2, triTop: 4, triUnder: 4.121, jardin: 2.879 });
  // la fenêtre propose la lisse, « avant » par défaut ; posés sur un triangle : pas de choix
  await page.evaluate(() => hangDialog(state.d.structures[1]));
  const sel = page.locator('#bdDlg [data-hg=chord]');
  await expect(sel).toHaveValue('f'); await expect(sel.locator('option')).toHaveText(['avant (côté salle)', 'arrière (côté lointain)', 'au centre']);
  await page.selectOption('#bdDlg [data-hg=top]', '1'); await expect(sel).toBeDisabled();
});

test('Alt + clic sur un projecteur (3D ou plan) : sa fiche — nom, mode, patch, position, X Y Z, focus', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Fiche' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const o = stAdd('pipe', { l: 6000, y: 3, z: 6 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:decoupe'); hangFixtures(o, { type: k, n: 3, position: 'Perche 1' });
    focusAdd({ name: 'Centre', x: 0, y: 0, z: 0 });
    state.tab = 'v3d'; render();
  });
  await v3ready(page); await page.waitForTimeout(500);
  await page.evaluate(() => V3.setView('top')); await page.waitForTimeout(300);
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  await altClick(page, await scr(page, "o.isMesh && o.userData.f && o.userData.f.fid === '2'"));
  const dlg = page.locator('#bdDlg');
  await expect(dlg.locator('h2')).toHaveText('Projecteur 2 — découpe (générique)');
  await dlg.locator('[data-fx=name]').fill('Face centre'); await dlg.locator('[data-fx=name]').press('Enter');
  await dlg.locator('[data-fx=patch]').fill('2.101'); await dlg.locator('[data-fx=patch]').press('Enter');
  await expect(dlg.locator('[data-fx=patch]')).toHaveValue('2.101');
  await dlg.locator('[data-fxp=z]').fill('5.5'); await dlg.locator('[data-fxp=z]').press('Enter');
  await dlg.locator('[data-fx=focus]').selectOption({ label: 'Centre' });
  await expect(dlg.locator('h2')).toHaveText('Projecteur 2 — Face centre');
  const f = await page.evaluate(() => { const f = state.d.fixtures.find(q => q.fid === '2'); return [f.name, f.univ, f.addr, f.z, f.m[11], f.focus === focusPts()[0].uid, f.purpose]; });
  expect(f).toEqual(['Face centre', 2, 101, 5.5, 5500, true, 'Centre']);
  await expect(dlg.locator('[data-fxpipe]')).toHaveText('Sa perche « Perche 1 »…');
  await dlg.locator('[data-bdx]').last().click();
  // sur le plan aussi
  await page.click('#tabs button[data-v=plan]'); await page.waitForTimeout(600);
  const uid = await page.evaluate(() => state.d.fixtures.find(q => q.fid === '3').uid);
  const fx = page.locator(`#planPages .pfx[data-k="f:${uid}"]`); await fx.scrollIntoViewIfNeeded();
  const b = await fx.boundingBox();
  await altClick(page, [b.x + b.width / 2, b.y + b.height / 2]);
  await expect(page.locator('#bdDlg h2')).toHaveText('Projecteur 3 — découpe (générique)');
});

test('fiche projecteur : changer de lisse (avant, arrière, centre) sur un pont carré', async ({ page }) => {
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Lisse' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const o = stAdd('box30', { l: 4000, y: 2, z: 5 }), p = stAdd('pipe', { l: 4000, y: 6, z: 5 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); hangFixtures(o, { type: k, n: 2, position: 'Pont', chord: 'f' }); hangFixtures(p, { type: k, n: 1, position: 'Tube' });
    await fxDialog(state.d.fixtures[0]);
  });
  const sel = page.locator('#bdDlg [data-fx=chord]');
  await expect(sel).toHaveValue('f');
  await sel.selectOption('b');
  expect(await page.evaluate(() => { const f = state.d.fixtures[0]; return [f.y, f.m[10], state.d.fixtures[1].y]; })).toEqual([2.121, 2121, 1.879]);
  await expect(page.locator('#bdDlg [data-fx=chord]')).toHaveValue('b');
  await page.locator('#bdDlg [data-fx=chord]').selectOption('c');
  expect(await page.evaluate(() => state.d.fixtures[0].y)).toBe(2);
  // sur un tube : pas de lisse
  await page.evaluate(() => fxDialog(state.d.fixtures[2]));
  await expect(page.locator('#bdDlg [data-fxp=x]')).toBeVisible(); await expect(page.locator('#bdDlg [data-fx=chord]')).toHaveCount(0);
});

test('supprimer : un projecteur depuis sa fiche, une position (projecteurs et pont) depuis son menu ; Ctrl + Z les rend ; plus de double-clic pour masquer', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Suppr' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const o = stAdd('box30', { l: 4000, y: 2, z: 5 }), p = stAdd('pipe', { l: 4000, y: 6, z: 5 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); hangFixtures(o, { type: k, n: 3, position: 'Pont' }); hangFixtures(p, { type: k, n: 2, position: 'Tube' });
    state.tab = 'plan'; render();
  });
  const count = () => page.evaluate(() => [state.d.fixtures.length, state.d.structures.length]);
  // plus de double-clic pour masquer
  const uid = await page.evaluate(() => state.d.fixtures[0].uid);
  const fx = page.locator(`#planPages .pfx[data-k="f:${uid}"]`); await fx.scrollIntoViewIfNeeded(); await fx.dblclick();
  expect(await page.evaluate(() => planHide().objs.length)).toBe(0);
  // la fiche : supprimer le projecteur
  await page.evaluate(() => fxDialog(state.d.fixtures[0]));
  await page.locator('#bdDlg [data-fxdel]').click();
  await expect(page.locator('#bdDlg')).toHaveCount(0);
  expect(await count()).toEqual([4, 2]);
  await page.waitForTimeout(800);   // deux modifications rapprochées s'annulent ensemble
  // le menu de la position : ses projecteurs et son pont
  await page.evaluate(() => barMenu('Tube', 300, 300));
  await page.locator('#rkMenu [data-bmdel]').click();
  expect(await count()).toEqual([2, 1]);
  expect(await page.evaluate(() => state.d.fixtures.every(f => f.position === 'Pont'))).toBe(true);
  // annuler
  await page.keyboard.press('Control+z');
  await expect.poll(count).toEqual([4, 2]);
});

test('Ajouter… : des projecteurs, tapés (en ligne au pas donné) ou posés en cliquant sur un pont (accrochés à sa lisse)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Ajout' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    stAdd('box30', { l: 6000, y: 3, z: 6 }); await ensurePlanGeo(); state.tab = 'v3d'; render();
  });
  await v3ready(page); await page.waitForTimeout(400);
  await page.click('[data-bdadd]');
  const dlg = page.locator('#bdDlg');
  await dlg.locator('[data-addt=fixture]').click();
  await expect(dlg.locator('[data-ad=type] option[value="fam:par"]')).toHaveCount(1);
  await dlg.locator('[data-ad=type]').selectOption('fam:par');
  await dlg.locator('[data-ad=n]').fill('3'); await dlg.locator('[data-ad=step]').fill('1');
  await dlg.locator('[data-ad=name]').fill('Sol'); await dlg.locator('[data-ad=x]').fill('2'); await dlg.locator('[data-ad=y]').fill('-1'); await dlg.locator('[data-ad=z]').fill('0.5');
  await dlg.locator('[data-adok]').click();
  await expect(dlg).toHaveCount(0);
  expect(await page.evaluate(() => state.d.fixtures.map(f => [f.fid, f.position, f.x, f.y, f.z, state.d.types[f.type].name]))).toEqual([['1', 'Sol', 1, -1, .5, 'PAR (générique)'], ['2', 'Sol', 2, -1, .5, 'PAR (générique)'], ['3', 'Sol', 3, -1, .5, 'PAR (générique)']]);
  // poser en cliquant sur le pont : accrochés dessous, lisse avant, autour du point cliqué
  await page.click('[data-bdadd]');
  await dlg.locator('[data-addt=fixture]').click();
  await dlg.locator('[data-ad=type]').selectOption('fam:par'); await dlg.locator('[data-ad=n]').fill('2');
  await dlg.locator('[data-adclick]').click();
  await expect(page.locator('#v3build')).toContainText('Projecteur(s)');
  await page.evaluate(() => V3.setView('top')); await page.waitForTimeout(300);
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  await page.mouse.click(...(await scr(page, "o.isMesh && o.userData.st && o.userData.st.kind === 'Truss'")));
  await expect.poll(() => page.evaluate(() => state.d.fixtures.length)).toBe(5);
  const h = await page.evaluate(() => state.d.fixtures.slice(3).map(f => [f.position, f.y, f.z]));
  expect(h.map(q => q[0])).toEqual(['Pont carré 30 1', 'Pont carré 30 1']);
  expect(h.map(q => q[1])).toEqual([2.879, 2.879]);
  expect(h[0][2]).toBeLessThan(6);
  expect(await page.evaluate(() => barStructs('Pont carré 30 1').length)).toBe(1);
});

test('nouveau projecteur sans X ni Y : au sol, sur une place libre (ni projecteur ni objet), faisceau vers le haut ; puis Alt + clic pour le placer', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Sol' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    stAdd('riser', { x: 0, y: 0 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'), a = addFixtures({ type: k, n: 1 }), b = addFixtures({ type: k, n: 3, step: .5 });
    const P = stPts(state.d.structures[0]), inBox = f => f.x >= Math.min(...P.map(p => p[0])) - .3 && f.x <= Math.max(...P.map(p => p[0])) + .3 && f.y >= Math.min(...P.map(p => p[1])) - .3 && f.y <= Math.max(...P.map(p => p[1])) + .3;
    const all = [...a, ...b], close = all.some((f, i) => all.some((g, j) => i !== j && Math.hypot(f.x - g.x, f.y - g.y) < .45));
    return { z: all.map(f => f.z), inRiser: all.some(inBox), close, up: a[0].m[8] };
  });
  expect(r).toEqual({ z: [0, 0, 0, 0], inRiser: false, close: false, up: -1 });
  // la fiche propose de le déplacer sur un axe
  await page.evaluate(() => { state.tab = 'v3d'; render(); });
  await v3ready(page);
  await page.evaluate(() => fxDialog(state.d.fixtures[0], null, () => {}));
  await expect(page.locator('#bdDlg [data-fxax]')).toHaveCount(3);
});

test('fiche projecteur : choisir où il est accroché (un pont, une perche, le sol)', async ({ page }) => {
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Accroche' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    stAdd('box30', { name: 'Face', l: 4000, y: 2, z: 6 }); stAdd('pipe', { name: 'Contre', l: 4000, y: 8, z: 7 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); addFixtures({ type: k, n: 2 });
    await fxDialog(state.d.fixtures[0]);
  });
  const sel = page.locator('#bdDlg [data-fx=hang]');
  await expect(sel.locator('option:checked')).toHaveText('au sol (posé)');
  await sel.selectOption({ label: 'Face' });
  let f = await page.evaluate(() => { const f = state.d.fixtures[0]; return [f.position, f.y, f.z < 6, f.m[8]]; });
  expect(f).toEqual(['Face', 1.879, true, 1]);
  await expect(page.locator('#bdDlg [data-fx=position]')).toHaveValue('Face');
  await expect(page.locator('#bdDlg [data-fx=chord]')).toHaveValue('f');
  // le second sur le même pont : à côté, pas par-dessus
  await page.evaluate(() => fxDialog(state.d.fixtures[1]));
  await page.locator('#bdDlg [data-fx=hang]').selectOption({ label: 'Face' });
  expect(await page.evaluate(() => Math.abs(state.d.fixtures[0].x - state.d.fixtures[1].x) >= .35)).toBe(true);
  // sur le tube, puis au sol
  await page.locator('#bdDlg [data-fx=hang]').selectOption({ label: 'Contre' });
  expect(await page.evaluate(() => { const f = state.d.fixtures[1]; return [f.position, f.y, f.z < 7]; })).toEqual(['Contre', 8, true]);
  await page.locator('#bdDlg [data-fx=hang]').selectOption('sol');
  expect(await page.evaluate(() => { const f = state.d.fixtures[1]; return [f.z, f.m[8]]; })).toEqual([0, -1]);
});

test('Répartir : choisir des projecteurs, puis un pas entre chaque ou une cote totale', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Répartir' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const o = stAdd('pipe', { l: 8000, y: 3, z: 6 }); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); hangFixtures(o, { type: k, n: 4, step: .5, position: 'P1' });
    state.tab = 'v3d'; render();
  });
  await v3ready(page); await page.waitForTimeout(400);
  await page.click('[data-bdspread]');
  await expect(page.locator('#v3build')).toContainText('Cliquez des projecteurs');
  await page.evaluate(() => V3.setView('top')); await page.waitForTimeout(300);
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  const p = await scr(page, "o.isMesh && o.userData.f && o.userData.f.fid === '2'");
  await page.keyboard.down('Control'); await page.mouse.click(p[0], p[1]); await page.keyboard.up('Control');
  const bar = page.locator('#v3build');
  await expect(bar).toContainText('4 projecteur(s)');
  await expect(bar).toContainText('actuel : pas 0,5 m · total 1,5 m');
  // le cadre jaune entoure le corps du projecteur, pas son faisceau
  const sz = await page.evaluate(() => V3.selBoxes.map(b => { const v = b.box.getSize(new THREE.Vector3()); return Math.max(v.x, v.y, v.z); }));
  expect(sz.length).toBe(4); expect(Math.max(...sz)).toBeLessThan(1);
  // pas de 1 m, centré
  await bar.locator('[data-spk=v]').fill('1'); await bar.locator('[data-spgo]').click();
  expect(await page.evaluate(() => state.d.fixtures.map(f => f.x))).toEqual([-1.5, -.5, .5, 1.5]);
  // cote totale 6 m, depuis le premier
  await page.locator('#v3build [data-spk=mode]').selectOption('total'); await page.locator('#v3build [data-spk=anchor]').selectOption('first');
  await page.locator('#v3build [data-spk=v]').fill('6'); await page.locator('#v3build [data-spk=v]').press('Enter');
  expect(await page.evaluate(() => state.d.fixtures.map(f => [f.x, f.m[9]]))).toEqual([[-1.5, -1500], [.5, 500], [2.5, 2500], [4.5, 4500]]);
  // les clics ne règlent pas le focus
  expect(await page.evaluate(() => state.d.fixtures.some(f => f.focus || f.aim))).toBe(false);
  await page.click('#v3build [data-bdend]'); await expect(page.locator('#v3build')).toBeHidden();
});

test('Ajouter… : un point de focus, tapé ou posé en cliquant', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => { const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'F' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d)); state.tab = 'v3d'; render(); });
  await v3ready(page); await page.waitForTimeout(300);
  await page.click('[data-bdadd]');
  const dlg = page.locator('#bdDlg');
  await dlg.locator('[data-addt=focus]').click();
  await expect(dlg.locator('[data-ad=l]')).toHaveCount(0);
  await dlg.locator('[data-ad=name]').fill('Centre'); await dlg.locator('[data-ad=x]').fill('1'); await dlg.locator('[data-ad=y]').fill('-2');
  await dlg.locator('[data-adok]').click();
  await expect(dlg).toHaveCount(0);
  expect(await page.evaluate(() => focusPts().map(o => [o.name, o.x, o.y, o.z]))).toEqual([['Centre', 1, -2, 0]]);
  // posé en cliquant au sol
  await page.click('[data-bdadd]'); await dlg.locator('[data-addt=focus]').click(); await dlg.locator('[data-adclick]').click();
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  const r = await page.evaluate(() => { const R = V3.renderer.domElement.getBoundingClientRect(); return [R.left + R.width / 2, R.top + R.height / 2]; });
  await page.mouse.click(r[0], r[1]);
  await expect.poll(() => page.evaluate(() => focusPts().length)).toBe(2);
});

test('Assembler : 3 ponts de 4 m bout à bout = une position, qui bouge d’un bloc ; accrocher sur toute la longueur ; désassembler', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Asm' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    [-4, 0, 4].forEach(x => stAdd('box30', { l: 4000, x, y: 2, z: 6 })); await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); hangFixtures(state.d.structures[0], { type: k, n: 2, position: 'Gauche' });
    state.tab = 'v3d'; render();
  });
  await v3ready(page); await page.waitForTimeout(400);
  await page.click('[data-bdasm]');
  await page.evaluate(() => V3.setView('top')); await page.waitForTimeout(300);
  await page.evaluate(() => V3.renderer.domElement.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  for (const i of [0, 1, 2]) await page.mouse.click(...(await scr(page, `o.isMesh && o.userData.st === state.d.structures[${i}]`)));
  const bar = page.locator('#v3build');
  await expect(bar).toContainText('3 structure(s)');
  await expect(bar.locator('[data-asmname]')).toHaveValue('Gauche');
  await bar.locator('[data-asmname]').fill('Pont face'); await bar.locator('[data-asmgo]').click();
  const a = await page.evaluate(() => ({ g: new Set(state.d.structures.map(o => o.grp)).size, bar: state.d.structures.map(o => o.bar), pos: state.d.fixtures.map(f => f.position), pipes: barPipes('Pont face').length }));
  expect(a).toEqual({ g: 1, bar: ['Pont face', 'Pont face', 'Pont face'], pos: ['Pont face', 'Pont face'], pipes: 1 });
  // une seule perche : la monter monte les 3 ponts et les projecteurs
  await page.evaluate(() => barSetPos('Pont face', { z: 7 }));
  expect(await page.evaluate(() => [...new Set(state.d.structures.map(o => o.z))].length)).toBe(1);
  // accrocher sur toute la longueur (12 m)
  const len = await page.evaluate(() => { const F = stFrame(state.d.structures[1]); return Math.round((F.a1 - F.a0) * 10) / 10; });
  expect(len).toBeGreaterThan(11.9);
  // déplacer une structure seule (menu d'objet) entraîne tout l'assemblage
  await page.evaluate(() => { objSetPos(state.d.structures[2], { y: 3 }); });
  expect(await page.evaluate(() => state.d.structures.map(o => o.y))).toEqual([3, 3, 3]);
  // désassembler depuis le menu de la position : 3 positions, chaque projecteur suit son pont
  await page.evaluate(() => barMenu('Pont face', 300, 300));
  await page.locator('#rkMenu [data-bmdis]').click();
  await expect(page.locator('#toast')).toContainText('Désassemblé : Pont face, Pont face 2, Pont face 3');
  expect(await page.evaluate(() => [state.d.structures.every(o => !o.grp), state.d.fixtures.map(f => f.position)])).toEqual([true, ['Pont face', 'Pont face']]);
});

test('Ajouter… : raccords — embase de sol (plaque carrée ou ronde), angles 90° et 45°, té, à la section choisie', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.evaluate(async () => { const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Raccords' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d)); state.tab = 'v3d'; render(); });
  await v3ready(page); await page.waitForTimeout(300);
  const dlg = page.locator('#bdDlg');
  const add = async (type, sec, x) => {
    await page.click('[data-bdadd]'); await dlg.locator(`[data-addt=${type}]`).click();
    if (sec) await dlg.locator(type === 'base' ? '[data-ad=shape]' : '[data-ad=sec]').selectOption(sec);
    await dlg.locator('[data-ad=x]').fill(String(x)); await dlg.locator('[data-adok]').click(); await expect(dlg).toHaveCount(0);
  };
  await page.click('[data-bdadd]'); await expect(dlg.locator('[data-addt=c45]')).toHaveText('Angle 45°');
  await dlg.locator('[data-addt=base]').click(); await expect(dlg.locator('[data-ad=sec]')).toHaveCount(0); await expect(dlg.locator('[data-ad=shape] option')).toHaveText(['carrée', 'ronde']);
  await dlg.locator('[data-bdx]').first().click();
  await add('base', 'r', -3); await add('c90', 'tri30', -1); await add('c45', null, 1); await add('tee', 'box40', 3); await add('base', null, -5);
  const r = await page.evaluate(async () => { await ensurePlanGeo(); return state.d.structures.map(o => [o.gen.type, o.gen.w, o.gen.h, o.z, stPts(o).length > 0]); });
  expect(r).toEqual([['baseR', 800, 10, 0, true], ['c90', 290, 260, 6, true], ['c45', 290, 290, 6, true], ['tee', 390, 390, 6, true], ['base', 800, 10, 0, true]]);
  // une embase n'est qu'une plaque : 10 mm d'épaisseur
  expect(await page.evaluate(() => { const P = stPts(state.d.structures[0]), zs = P.map(p => p[2]); return Math.round((Math.max(...zs) - Math.min(...zs)) * 1000); })).toBeLessThanOrEqual(10);
  // étendue d'un té de bras 0,5 m : 1 m d'un bout à l'autre
  const ext = await page.evaluate(() => { const P = stPts(state.d.structures[3]), xs = P.map(p => p[0]); return Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100; });
  expect(ext).toBeGreaterThan(.98); expect(ext).toBeLessThan(1.1);
  await page.evaluate(() => V3.setView('persp')); await page.waitForTimeout(500);
  await page.locator('#v3d canvas, #view canvas').first().screenshot({ path: '/home/claude/work/joints.png' });
});

test('Assembler en raccordant : embase → tour → angle 90° → pont, bout à bout, projecteurs compris', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  const r = await page.evaluate(async () => {
    const d = ensureLieu(newDossier({ fixtures: [], types: {}, structures: [], titre: 'Raccords' })); d.meta.id = newUuid(); d.meshes = {}; load(checkDossier(d));
    const b = stAdd('base', { x: 0, y: 0 }), tw = stAdd('tower', { x: 5, y: 5 }), c = stAdd('c90', { x: -4, y: 3, z: 6 }), tr = stAdd('box30', { l: 3000, x: 3, y: 1, z: 7 });
    const tr2 = stAdd('box30', { l: 2000, x: -2, y: 4, z: 6, rz: 30 });
    await ensurePlanGeo();
    const k = await hangTypeKey('fam:par'); hangFixtures(tr, { type: k, n: 1, position: 'Pont' });
    const f0 = state.d.fixtures[0], off = [f0.x - tr.x, f0.y - tr.y, f0.z - tr.z];
    const n = snapStructs([b, tw, c, tr, tr2]); assembleStructs([b, tw, c, tr, tr2], 'Portique');
    const r3 = v => Math.round(v * 1000) / 1000 + 0, f = state.d.fixtures[0];
    return { n, tw: [tw.x, tw.y, r3(tw.z)], c: [c.x, c.y, r3(c.z)], tr: [r3(tr.x), r3(tr.y), r3(tr.z)], tr2: [r3(tr2.x), r3(tr2.y), r3(tr2.z), Math.round(((tr2.rz % 360) + 360) % 360)],
      fx: [r3(f.x - tr.x), r3(f.y - tr.y), r3(f.z - tr.z)].map((v, i) => r3(v - off[i])), grp: new Set([b, tw, c, tr, tr2].map(o => o.grp)).size, pos: f.position };
  });
  expect(r).toEqual({ n: 4, tw: [0, 0, 2.01], c: [0, 0, 4.155], tr: [2, 0, 4.155], tr2: [0, 1.5, 4.155, 90], fx: [0, 0, 0], grp: 1, pos: 'Portique' });
});
