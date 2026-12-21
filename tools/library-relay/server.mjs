#!/usr/bin/env node
// Le relais sur ton propre serveur (Node 18 ou plus), derrière ton proxy HTTPS :
//   GITHUB_TOKEN=… REPO=mart1ver/OPlanFeu ALLOW_ORIGIN=https://mart1ver.github.io PORT=8787 node tools/library-relay/server.mjs
import http from 'node:http';
import { handle } from './worker.mjs';
const PORT = +process.env.PORT || 8787;
http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c);
  const req = new Request(`http://localhost${rq.url}`, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : Buffer.concat(chunks) });
  const ip = String(rq.headers['x-forwarded-for'] || rq.socket.remoteAddress || '').split(',')[0].trim();
  const res = await handle(req, process.env, ip).catch(e => new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 }));
  rs.writeHead(res.status, Object.fromEntries(res.headers)); rs.end(Buffer.from(await res.arrayBuffer()));
}).listen(PORT, () => console.log(`relais de la bibliothèque : http://localhost:${PORT}`));
