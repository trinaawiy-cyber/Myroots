import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';

const host = '127.0.0.1';
const port = Number(process.env.MYROOTS_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('MYROOTS_PORT harus berupa angka dari 1 sampai 65535.');
}

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/tasks.js', ['tasks.js', 'text/javascript; charset=utf-8']],
  ['/storage.js', ['storage.js', 'text/javascript; charset=utf-8']],
]);
const required = ['index.html', 'styles.css', 'app.js', 'tasks.js', 'storage.js'];
const acceptableHosts = new Set([
  `localhost:${port}`,
  `127.0.0.1:${port}`,
  ...(port === 80 ? ['localhost', '127.0.0.1'] : []),
]);

function assetUrl(filename) {
  return new URL(`./public/${filename}`, import.meta.url);
}

function send(request, response, code, body, contentType = 'text/plain; charset=utf-8') {
  response.writeHead(code, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

const server = createServer(async (request, response) => {
  if (!acceptableHosts.has(request.headers.host?.toLowerCase())) {
    send(request, response, 400, 'Alamat demo hanya tersedia di localhost.');
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    send(request, response, 405, 'Metode HTTP tidak didukung.');
    return;
  }

  const pathname = (request.url ?? '').split('?', 1)[0];
  if (pathname === '/favicon.ico') {
    send(request, response, 204, '');
    return;
  }
  if (pathname === '/health') {
    const checks = await Promise.allSettled(required.map((filename) => access(assetUrl(filename))));
    const missing = required.filter((_, index) => checks[index].status === 'rejected');
    const ready = missing.length === 0;
    send(request, response, ready ? 200 : 503, JSON.stringify({ ready, missing }), 'application/json; charset=utf-8');
    return;
  }

  const asset = assets.get(pathname);
  if (!asset) {
    send(request, response, 404, 'Halaman tidak tersedia.');
    return;
  }
  const [filename, contentType] = asset;
  try {
    const content = await readFile(assetUrl(filename));
    send(request, response, 200, content, contentType);
  } catch (error) {
    if (error.code === 'ENOENT') {
      send(request, response, 503, 'Prototipe sedang disiapkan.');
      return;
    }
    console.error(error);
    send(request, response, 500, 'Aset prototipe tidak bisa dimuat.');
  }
});

server.on('error', (error) => {
  console.error(`Server MYROOTS gagal berjalan: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`Dashboard MYROOTS tersedia di http://localhost:${port}`);
});