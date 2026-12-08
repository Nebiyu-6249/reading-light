// Serves the fixture on two origins. The second sends no CORS headers, like most image hosts.
import { readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'rolldown';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

await import('../readme-extract.mjs');
rmSync(here('./.build'), { recursive: true, force: true });
await build({
  input: { fixture: here('./fixture.tsx'), pdf: here('./pdf-fixture.ts'), readme: here('./readme-fixture.tsx') },
  platform: 'browser',
  transform: { define: { 'process.env.NODE_ENV': '"production"' } },
  // The component's 'use client' directive means nothing in this bundle.
  onLog: (level, log, handler) => log.code !== 'MODULE_LEVEL_DIRECTIVE' && handler(level, log),
  // Split like an app would be, so the detector really loads on demand.
  output: { dir: here('./.build'), entryFileNames: '[name].js', format: 'esm', minify: false },
  logLevel: 'warn',
});

const files = {
  '/': ['text/html', '<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="root"></div><script type="module" src="/fixture.js"></script>'],
  '/readme.html': ['text/html', '<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="root"></div><script type="module" src="/readme.js"></script>'],
  '/pdf.html': ['text/html', '<!doctype html><meta charset="utf-8"><body><script type="module" src="/pdf.js"></script>'],
  '/page.jpg': ['image/jpeg', () => readFileSync(here('../../../../apps/demo/public/samples/article.jpg'))],
  // The same image from a server that allows CORS.
  '/cors/page.jpg': ['image/jpeg', () => readFileSync(here('../../../../apps/demo/public/samples/article.jpg')), true],
};

const serve = (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  const chunk = /^\/[\w.-]+\.js$/.test(path) ? ['text/javascript', () => readFileSync(here('./.build' + path))] : null;
  const file = files[path] ?? chunk;
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  const body = typeof file[1] === 'function' ? file[1]() : file[1];
  const cors = file[2] ? { 'access-control-allow-origin': '*' } : {};
  res.writeHead(200, { 'content-type': file[0], 'cache-control': 'no-store', ...cors }).end(body);
};

createServer(serve).listen(4401);
createServer(serve).listen(4402);
console.log('fixture on http://localhost:4401 and http://127.0.0.1:4402');
