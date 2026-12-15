const fs = require('fs');
const path = require('path');
const { NO_FRAMING } = require('./http-utils');

/** The browser extension's side panel frames the GUI page opened with ?ext=1 (extension/); every other answer stays unframable. */
const EXTENSION_FRAMING = { 'Content-Security-Policy': 'frame-ancestors chrome-extension:' };
const framingFor = (pathname, search) => (pathname === '/' && new URLSearchParams(search).get('ext') === '1' ? EXTENSION_FRAMING : NO_FRAMING);

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

/** Serves a file from public/. Rejects paths that escape that folder. */
function serveStatic(request, response) {
  const { pathname, search } = new URL(request.url, 'http://localhost');
  if (pathname === '/favicon.ico') {
    response.writeHead(302, { Location: '/icon.svg' });
    return response.end();
  }
  const filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname.slice(1));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    response.writeHead(403);
    return response.end();
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404);
      return response.end('Not found');
    }
    response.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store', ...framingFor(pathname, search),
    });
    response.end(data);
  });
}

module.exports = { serveStatic, framingFor };
