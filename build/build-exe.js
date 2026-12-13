#!/usr/bin/env node
/**
 * Packs the GUI into a folder with ClaudeGUI.exe (Node single-executable application).
 *   node build/build-exe.js              -> release/ClaudeGUI/ for Windows x64 (downloads the matching node.exe)
 *   node build/build-exe.js --host       -> same for this machine (for testing the packaging)
 * Output: ClaudeGUI(.exe), app/ (server.js, lib/, public/), config.json (editable, also from inside the GUI), data/ (created at run time).
 * Needs network once: node.exe from nodejs.org (same version as the one running this script) and `npx postject`.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const host = process.argv.includes('--host');
const win = !host;
const out = path.join(root, 'release', 'ClaudeGUI');
const work = path.join(root, 'release', '.work');
const exeName = win || process.platform === 'win32' ? 'ClaudeGUI.exe' : 'ClaudeGUI';

const download = (url, file) => new Promise((resolve, reject) => {
  https.get(url, response => {
    if ([301, 302].includes(response.statusCode)) return download(response.headers.location, file).then(resolve, reject);
    if (response.statusCode !== 200) return reject(new Error(`${url}: HTTP ${response.statusCode}`));
    response.pipe(fs.createWriteStream(file)).on('finish', resolve).on('error', reject);
  }).on('error', reject);
});

(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'app'), { recursive: true });
  fs.mkdirSync(work, { recursive: true });

  // 1. the app as plain files (no tests, docs or dev fakes)
  fs.copyFileSync(path.join(root, 'server.js'), path.join(out, 'app', 'server.js'));
  for (const dir of ['lib', 'public']) fs.cpSync(path.join(root, dir), path.join(out, 'app', dir), { recursive: true });
  fs.copyFileSync(path.join(root, 'config.json'), path.join(out, 'config.json'));

  // 2. the launcher blob
  fs.copyFileSync(path.join(__dirname, 'launcher.js'), path.join(work, 'launcher.js'));
  fs.writeFileSync(path.join(work, 'sea-config.json'), JSON.stringify({ main: 'launcher.js', output: 'sea.blob', disableExperimentalSEAWarning: true }));
  execFileSync(process.execPath, ['--experimental-sea-config', 'sea-config.json'], { cwd: work, stdio: 'inherit' });

  // 3. node binary (Windows: node.exe of the same version, so the blob matches) + inject
  const target = path.join(out, exeName);
  // On a Windows x64 machine the node.exe running this script is the right one (same version as the blob): no download.
  if (win && !(process.platform === 'win32' && process.arch === 'x64')) await download(`https://nodejs.org/dist/${process.version}/win-x64/node.exe`, target);
  else fs.copyFileSync(process.execPath, target);
  const args = ['--yes', 'postject', target, 'NODE_SEA_BLOB', path.join(work, 'sea.blob'), '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'];
  if (process.platform === 'darwin' && !win) args.push('--macho-segment-name', 'NODE_SEA');
  if (process.platform === 'win32') { // npx.cmd needs a shell since Node 20.12 (EINVAL otherwise); quote the arguments (paths hold spaces)
    execFileSync('npx.cmd', args.map(arg => `"${arg}"`), { stdio: 'inherit', shell: true });
  } else execFileSync('npx', args, { stdio: 'inherit' });
  if (!win) fs.chmodSync(target, 0o755);

  fs.writeFileSync(path.join(out, 'README.txt'), [
    'Claude Code GUI',
    '',
    `Run ${exeName}: a console window opens (keep it open while working) and Chrome (else Edge) opens the GUI as an app window, http://127.0.0.1:<port>.`,
    'Settings: config.json beside the program, or inside the GUI: settings (gear) -> "הגדרות התוכנה (config.json)". Restart after saving.',
    'Data (sessions, attachments): the data/ folder beside the program.',
    'Claude Code itself must be installed; its path is claudePath in config.json.',
    '',
  ].join('\n'));
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`\nDone: ${out}`);
})().catch(error => { console.error(error.message); process.exit(1); });
