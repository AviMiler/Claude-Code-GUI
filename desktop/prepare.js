/** Copies the app (server.js, lib/, public/) and the default config into desktop/app before electron-builder packs it. */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const out = path.join(__dirname, 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
fs.copyFileSync(path.join(root, 'server.js'), path.join(out, 'server.js'));
for (const dir of ['lib', 'public']) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
fs.copyFileSync(path.join(root, 'config.json'), path.join(__dirname, 'config.default.json'));
