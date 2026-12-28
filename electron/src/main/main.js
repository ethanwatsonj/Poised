const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme } = require('electron');
const { Library } = require('./library');
const { Processing } = require('./processing');
const { handleRequests } = require('./protocol');
const helper = require('./helper');

const isDevelopment = process.argv.includes('--dev');
const videoExtensions = ['mov', 'mp4', 'm4v', 'qt', 'avi', 'mpg', 'mpeg', 'm2v', 'ts', 'mts', 'm2ts', '3gp', '3g2'];

let library;
let processing;

const broadcast = (channel, ...values) => {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, ...values);
};

// MARK: Windows

const boundsFile = () => path.join(app.getPath('userData'), 'window.json');

function savedBounds() {
  try {
    return JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
  } catch {
    return { width: 1280, height: 860 };
  }
}

function createWindow() {
  const isFirst = BrowserWindow.getAllWindows().length === 0;
  const { width, height, x, y } = savedBounds();
  const window = new BrowserWindow({
    width,
    height,
    ...(isFirst ? { x, y } : {}),
    minWidth: 560,
    minHeight: 420,
    title: 'Poised',
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 19, y: 19 },
    backgroundColor: '#E9E9D8',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  window.once('ready-to-show', () => window.show());
  window.on('close', () => fs.writeFileSync(boundsFile(), JSON.stringify(window.getNormalBounds())));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.loadURL('app://well-versed/index.html');
  return window;
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    {
      label: 'File',
      submenu: [
        { label: 'New Window', accelerator: 'Command+N', click: createWindow },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    { role: 'editMenu' },
    isDevelopment
      ? { role: 'viewMenu' }
      : { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

/** In development, shows interface edits in the open window without restarting. */
function watchInterface() {
  let timer;
  fs.watch(path.join(__dirname, '../renderer'), { recursive: true }, (_event, file) => {
    clearTimeout(timer);
    timer = setTimeout(() => broadcast(file?.endsWith('.css') ? 'styles-changed' : 'interface-changed'), 80);
  });
}

// MARK: Requests from the interface

function handleInterface() {
  ipcMain.handle('list', () => library.list());

  ipcMain.handle('import', async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      properties: ['openFile'],
      filters: [{ name: 'Videos', extensions: videoExtensions }],
    });
    if (canceled || filePaths.length === 0) return null;
    try {
      const item = await library.add(filePaths[0]);
      processing.process(item.id);
      return item.id;
    } catch (error) {
      console.error('Failed to copy video:', error);
      return null;
    }
  });

  ipcMain.handle('rename', (_event, id, title) => library.update(id, { title: String(title) }));

  ipcMain.on('row-menu', (event, id) => {
    Menu.buildFromTemplate([
      { label: 'Rename', click: () => event.sender.send('start-rename', id) },
      { type: 'separator' },
      {
        label: 'Delete',
        click: () => {
          processing.cancel(id);
          library.remove(id);
        },
      },
    ]).popup({ window: BrowserWindow.fromWebContents(event.sender) });
  });

  ipcMain.handle('waveform', async (_event, id, count) => {
    const item = library.get(id);
    if (!item) return [];
    let bars = [];
    await helper.run(['waveform', library.videoPath(item), String(Number(count))], (type, value) => {
      if (type === 'waveform') bars = value;
    }).done;
    return bars;
  });

  // Makes a playable copy of a video whose format the window can't play. Shares one job per video.
  const conversions = new Map();
  ipcMain.handle('convert', (_event, id) => {
    const item = library.get(id);
    if (!item) return false;
    const output = library.playbackPath(item);
    if (fs.existsSync(output)) return true;
    if (!conversions.has(id)) {
      const partial = output.replace(/\.mp4$/, '.partial.mp4');
      fs.rmSync(partial, { force: true });
      conversions.set(id, helper.run(['convert', library.videoPath(item), partial], () => {}).done.then((succeeded) => {
        conversions.delete(id);
        if (!succeeded || !library.get(id)) {
          fs.rmSync(partial, { force: true });
          return false;
        }
        fs.renameSync(partial, output);
        return true;
      }));
    }
    return conversions.get(id);
  });
}

// MARK: Launch

// The app used to be called Well Versed. Its folder keeps that name so saved videos are still found.
app.setPath('userData', process.env.VERSED_DATA || path.join(app.getPath('appData'), 'Well Versed'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window) window.focus();
    else createWindow();
  });
  app.whenReady().then(() => {
    nativeTheme.themeSource = 'light';
    // The built app has its own icon; in development the Dock would show Electron's. macOS doesn't
    // round icons set this way, so dock.png already has the rounded shape and margin.
    if (isDevelopment) app.dock.setIcon(path.join(__dirname, '../../native/icon/dock.png'));
    library = new Library(app.getPath('userData'), (items) => broadcast('library', items));
    processing = new Processing(library);
    handleRequests(library);
    handleInterface();
    buildMenu();
    createWindow();
    if (isDevelopment) watchInterface();
    processing.resumeInterrupted();
  });
  app.on('activate', () => {
    if (app.isReady() && BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  // Mac apps stay open after their last window closes.
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => processing?.quit());
}
