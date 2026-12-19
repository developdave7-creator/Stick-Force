const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('node:path');

let win = null; let closing = false;
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 800, minHeight: 450, backgroundColor: '#05060c', show: false,
    title: 'Nexus Stickforce: Rift Arena', icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); // never open external windows
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  // Safe shutdown: ask the renderer to flush its save, then close (with a timeout safeguard).
  win.on('close', (e) => {
    if (closing) return; e.preventDefault(); closing = true;
    const done = () => { try { win.destroy(); } catch {} };
    ipcMain.once('app:flushed', done);
    try { win.webContents.send('app:before-quit'); } catch { done(); }
    setTimeout(done, 1500);
  });
  win.on('closed', () => { win = null; });
}

ipcMain.on('win:fullscreen', (_e, v) => { if (win) win.setFullScreen(!!v); });
ipcMain.on('win:size', (_e, w, h) => { if (win && !win.isFullScreen()) { win.setSize(Math.max(800, w), Math.max(450, h)); win.center(); } });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
