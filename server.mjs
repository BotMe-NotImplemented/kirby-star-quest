import { createServer } from 'node:http';
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { ASSET_MANIFEST } from './src/config/assetManifest.js';

const root = realpathSync(fileURLToPath(new URL('.', import.meta.url)));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

function reply(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function publicPath(path) {
  return !isAbsolute(path) && path.split(/[\\/]/).every(part =>
    part && !part.startsWith('.') && !/[\x00-\x1f:]/u.test(part) &&
    !/[. ]$/.test(part) && !/^(data|node_modules)$/i.test(part));
}

export function createStaticServer() {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache');
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      return reply(res, 405, 'Method not allowed');
    }
    try {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const path = url === '/' ? 'index.html' : url.slice(1);
      if (!url.startsWith('/') || !publicPath(path)) return reply(res, 403, 'Forbidden');
      const file = await realpath(resolve(root, path));
      const local = relative(root, file);
      if (local.startsWith('..' + sep) || !publicPath(local)) return reply(res, 403, 'Forbidden');
      const info = await stat(file);
      if (!info.isFile()) return reply(res, 404, 'Not found');
      // One optional discovery request avoids 37 missing-image requests on a clean checkout.
      if (req.method === 'HEAD' && local === 'index.html') {
        const keys = Object.keys(ASSET_MANIFEST).filter(key => existsSync(resolve(root, ASSET_MANIFEST[key])));
        res.setHeader('X-Game-Assets', keys.join(','));
      }
      res.writeHead(200, {
        'Content-Type': mime[extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': info.size,
      });
      if (req.method === 'HEAD') return res.end();
      await pipeline(createReadStream(file), res);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error instanceof URIError) return reply(res, 400, 'Bad URL');
      reply(res, 404, 'Not found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createStaticServer();
  server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
    console.log('Dream Star Quest   http://127.0.0.1:' + server.address().port);
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'disconnect']) {
    process.once(signal, () => { server.close(); server.closeIdleConnections(); });
  }
}
