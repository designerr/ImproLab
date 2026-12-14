// Десктопна оболонка Імпро-Лаб (Electron): окреме вікно без браузера
const { app, BrowserWindow, session, shell } = require('electron');
const path = require('path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 950, minWidth: 900, minHeight: 600,
    title: 'Імпро-Лаб', backgroundColor: '#13151b', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, '..', 'index.html'));
  // самоперевірка для розробки: IMPROLAB_SELFTEST=1 npm start
  if (process.env.IMPROLAB_SELFTEST) {
    win.webContents.on('did-finish-load', async () => {
      const r = await win.webContents.executeJavaScript(`(async () => {
        const errs = []; window.addEventListener("error", e => errs.push(e.message)); generateNow(0, true); startPlay(); const p0 = P.playing; await new Promise(r => setTimeout(r, 3000));
        const ok = { p0, errs, endTime: P.endTime, blocks: state.blocks.length, playing: P.playing, audio: Snd.ctx.state, cur: P.curBlock, svg: !!document.querySelector('#instrument svg') };
        stopPlay(); return JSON.stringify(ok); })()`);
      console.log('SELFTEST ' + r); app.quit();
    });
  }
  // зовнішні посилання — у системному браузері
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  // дозволяємо лише мікрофон (для шляху навчання)
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) =>
    cb(perm === 'media' && (!details.mediaTypes || details.mediaTypes.every(t => t === 'audio'))));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media');
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
