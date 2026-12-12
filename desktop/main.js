/**
 * Electron shell: runs the GUI's own server (server.js) inside this process and shows it in a window.
 * Config and data live in the user's profile (app.getPath('userData')) so an installed program can write them:
 * config.json is seeded from the default one on first run and is editable from the GUI's settings.
 * Started as `"<exe>" script.js args` (the verify Stop hook uses process.execPath) it only runs that script, like node.
 */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(process.defaultApp ? 2 : 1); // `electron . args` (dev) has the app folder in front
const script = args[0];
const asNode = script && /\.[cm]?js$/i.test(script) && path.resolve(script) !== path.resolve(__filename) && fs.existsSync(script);
if (asNode) {
  process.argv = [process.argv[0], path.resolve(script), ...args.slice(1)];
  require(path.resolve(script));
} else {
  start();
}

function start() {
  const { app, BrowserWindow, shell, Menu } = require('electron');
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }

  const appDir = fs.existsSync(path.join(__dirname, 'app')) ? path.join(__dirname, 'app') : path.join(__dirname, '..');
  const userData = app.getPath('userData');
  const configFile = path.join(userData, 'config.json');
  fs.mkdirSync(userData, { recursive: true });
  if (!fs.existsSync(configFile)) {
    const seed = [path.join(__dirname, 'config.default.json'), path.join(appDir, 'config.json')].find(file => fs.existsSync(file));
    if (seed) fs.copyFileSync(seed, configFile);
  }
  process.env.CLAUDE_GUI_CONFIG ||= configFile;
  process.env.CLAUDE_GUI_DATA ||= path.join(userData, 'data');
  // the settings panel's "restart" button (lib/app-config/) calls this
  globalThis.claudeGuiRestart = () => { app.relaunch(); app.exit(0); };

  let window;
  const open = () => {
    const { loadConfig } = require(path.join(appDir, 'lib', 'config'));
    const { port } = loadConfig();
    require(path.join(appDir, 'server.js'));
    window = new BrowserWindow({
      width: 1400, height: 900, minWidth: 900, minHeight: 600, title: 'Claude Code', autoHideMenuBar: true,
      icon: path.join(appDir, 'public', 'icon.png'), backgroundColor: '#1f1f1f',
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    Menu.setApplicationMenu(null);
    // Every link that would open a new window goes to the real browser instead
    window.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    const url = `http://127.0.0.1:${port}`;
    const load = (attempt = 0) => window.loadURL(url).catch(() => { if (attempt < 20) setTimeout(() => load(attempt + 1), 250); });
    load();
    window.on('closed', () => { window = null; });
  };

  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(open);
}
