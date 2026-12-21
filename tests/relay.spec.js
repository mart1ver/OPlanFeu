// Bibliothèque : envoi sans compte GitHub, par le relais (appli et relais lui-même)
const { test, expect, loadSynthetic, openCfg } = require('./helpers');
const path = require('path');

test('bibliothèque : envoyer une définition sans compte GitHub, par le relais', async ({ page }) => {
  const sent = [];
  await page.route('**/library/index.json', r => r.fulfill({ contentType: 'application/json', body: '{"version":1,"items":[]}' }));
  await page.route('**/library/relay.json', r => r.fulfill({ contentType: 'application/json', body: '{"url":"https://relais.example/"}' }));
  await page.route('https://relais.example/', r => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, url: 'https://github.com/mart1ver/OPlanFeu/pull/42', number: 42 }) }); });
  await loadSynthetic(page, d => { d.lieu = { points: [], boards: [], lines: [], netLinks: [], dmxLines: [], consoles: [], racks: [], devices: [], models: [{ id: 'm1', name: 'GS108', maker: 'Netgear', kind: 'switch', eth: 8 }, { id: 'm2', name: 'Node 8', maker: 'Acme', kind: 'node', dmxOut: 8 }] }; });
  await openCfg(page);
  await page.click('#tabs button[data-v=net]'); await page.click('#view [data-nv=models]');
  await page.click('#view [data-libshare="model:m1"]');
  const dlg = page.locator('#libDlg');
  await expect(dlg.locator('[data-lsrelay]')).toBeVisible();
  await expect(dlg.locator('[data-lsgo]')).toHaveText('Avec mon compte GitHub…');
  await expect(dlg).toContainText('sans compte');
  await dlg.locator('[data-lsf=author]').fill('Zoé');
  await dlg.locator('[data-lsrelay]').click();
  await expect(dlg.locator('[data-lsmsg]')).toContainText('Merci, c’est envoyé !');
  await expect(dlg.locator('[data-lsmsg] a')).toHaveAttribute('href', 'https://github.com/mart1ver/OPlanFeu/pull/42');
  expect(sent[0]).toEqual({ dir: 'models', filename: 'netgear-gs108.json', entry: { oplanfeu: 1, cat: 'model', name: 'GS108', maker: 'Netgear', kind: 'switch', eth: 8, author: 'Zoé' } });
  // tout partager : un lot
  await dlg.locator('[data-libx]').click();
  await page.click('#view [data-libshareall]');
  const ad = page.locator('#libDlg');
  await expect(ad.locator('[data-lsrelay]')).toHaveText('Envoyer 2 définition(s)');
  await ad.locator('[data-lsrelay]').click();
  await expect(ad.locator('[data-lsmsg]')).toContainText('voir la demande n° 42');
  expect([sent[1].dir, sent[1].entry.cat, sent[1].entry.items.length, sent[1].entry.author]).toEqual(['packs', 'pack', 2, 'Zoé']);
});

test('relais de la bibliothèque : vérifie, puis branche + fichier + pull request sur GitHub', async () => {
  const { handle } = await import(path.resolve(__dirname, '../tools/library-relay/worker.mjs'));
  const env = { GITHUB_TOKEN: 'jeton', REPO: 'moi/OPlanFeu', BASE: 'main', ALLOW_ORIGIN: 'https://moi.github.io' }, calls = [];
  const real = global.fetch;
  global.fetch = async (url, o = {}) => {
    calls.push([o.method || 'GET', url.replace('https://api.github.com/repos/moi/OPlanFeu', ''), o.body ? JSON.parse(o.body) : null, o.headers && o.headers.authorization]);
    const u = url.replace('https://api.github.com/repos/moi/OPlanFeu', '');
    if (u.startsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'abc' } }));
    if (u.startsWith('/contents/library/models/netgear-gs108.json?')) return new Response('{}', { status: 200 });   // déjà pris
    if (u.startsWith('/contents/') && !o.method) return new Response('{}', { status: 404 });
    if (u === '/git/refs') return new Response('{}', { status: 201 });
    if (u.startsWith('/contents/')) return new Response('{}', { status: 201 });
    if (u === '/pulls') return new Response(JSON.stringify({ html_url: 'https://github.com/moi/OPlanFeu/pull/7', number: 7 }), { status: 201 });
    return new Response('?', { status: 500 });
  };
  try {
    const req = (body, origin = 'https://moi.github.io', method = 'POST') => new Request('https://relais/', { method, headers: { origin, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
    // origine et définition refusées
    expect((await handle(req({}), env, '1.1.1.1')).status).toBe(422);
    expect((await handle(req({ dir: 'models', entry: { cat: 'model', name: 'X' } }, 'https://ailleurs.example'), env)).status).toBe(403);
    const bad = await handle(req({ dir: 'models', entry: { cat: 'model', name: 'X', kind: 'grille-pain' } }), env, '1.1.1.2');
    expect([bad.status, (await bad.json()).error]).toEqual([422, 'définition refusée : valeur invalide pour "kind"']);
    expect((await handle(req(null, 'https://moi.github.io', 'OPTIONS'), env)).headers.get('access-control-allow-origin')).toBe('https://moi.github.io');
    // une bonne : une branche, le fichier (nom libre : « -2 »), la pull request
    const ok = await handle(req({ dir: 'models', filename: 'netgear-gs108.json', entry: { oplanfeu: 1, cat: 'model', name: 'GS108', maker: 'Netgear', kind: 'switch', eth: 8, author: 'Zoé' } }), env, '1.1.1.3');
    expect(await ok.json()).toEqual({ ok: true, url: 'https://github.com/moi/OPlanFeu/pull/7', number: 7 });
    const w = calls.filter(c => c[0] !== 'GET');
    expect(w.map(c => [c[0], c[1].split('?')[0]])).toEqual([['POST', '/git/refs'], ['PUT', '/contents/library/models/netgear-gs108-2.json'], ['POST', '/pulls']]);
    expect(w[0][2]).toEqual({ ref: expect.stringMatching(/^refs\/heads\/library\/netgear-gs108-/), sha: 'abc' });
    expect(JSON.parse(Buffer.from(w[1][2].content, 'base64').toString('utf8'))).toMatchObject({ name: 'GS108', author: 'Zoé' });
    expect([w[2][2].title, w[2][2].base, w[0][3]]).toEqual(['Bibliothèque : « GS108 » (Zoé)', 'main', 'Bearer jeton']);
    // limite d'envois par adresse
    const env2 = { ...env, MAX_PER_HOUR: '1' }, e = { dir: 'racks', entry: { cat: 'rack', name: 'Flight', units: 12 } };
    expect((await handle(req(e), env2, '9.9.9.9')).status).toBe(200);
    expect((await handle(req(e), env2, '9.9.9.9')).status).toBe(429);
  } finally { global.fetch = real; }
});
