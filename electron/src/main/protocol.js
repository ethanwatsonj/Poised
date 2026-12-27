// Serves the interface, fonts and videos to the window from one private app:// address.
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { protocol } = require('electron');

const rendererDirectory = path.join(__dirname, '../renderer');
const systemFonts = { 'new-york.ttf': '/System/Library/Fonts/NewYork.ttf' };
const contentTypes = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.ttf': 'font/ttf',
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

async function serveFile(file, contentType, rangeHeader) {
  let size;
  try {
    ({ size } = await fs.promises.stat(file));
  } catch {
    return new Response('Not found', { status: 404 });
  }

  const headers = { 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader ?? '');
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(size - Number(range[2]), 0);
    if (range[1] && range[2]) end = Math.min(Number(range[2]), end);
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  const body = size === 0 ? null : Readable.toWeb(fs.createReadStream(file, { start, end }));
  return new Response(body, { status: headers['Content-Range'] ? 206 : 200, headers });
}

function handleRequests(library) {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const range = request.headers.get('Range');
    const [, section, name] = url.pathname.split('/');

    if (section === 'video') {
      const item = library.get(name);
      if (!item) return new Response('Not found', { status: 404 });
      const file = url.searchParams.has('converted') ? library.playbackPath(item) : library.videoPath(item);
      return serveFile(file, 'video/mp4', range);
    }
    if (section === 'system-font') {
      return systemFonts[name]
        ? serveFile(systemFonts[name], 'font/ttf', range)
        : new Response('Not found', { status: 404 });
    }

    const file = path.join(rendererDirectory, decodeURIComponent(url.pathname));
    if (!file.startsWith(rendererDirectory + path.sep)) return new Response('Not found', { status: 404 });
    return serveFile(file, contentTypes[path.extname(file)] ?? 'application/octet-stream', range);
  });
}

module.exports = { handleRequests };
