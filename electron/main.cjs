// Floating desktop companion: a frameless, transparent, always-on-top window showing the app at localhost:3001.
// Run: npm run companion   (starts the Next.js dev server too if it isn't running)
const { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, ipcMain, screen, shell } = require("electron");
const { spawn, execSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

const APP_URL = "http://127.0.0.1:3001"; // dev server listens on this PC only
// Exact origin match: a prefix check would also pass "http://127.0.0.1:30010" or "...3001.evil.com".
const isApp = (u) => { try { return new URL(u).origin === APP_URL; } catch { return false; } };
const fromApp = (e) => isApp(e.senderFrame?.url ?? "");
const SMALL = { width: 180, height: 190 };
const BIG = { width: 400, height: 640 };
let win, server, cursor, lastShot, pending, child;
const STOP_KEY = "Control+Alt+Q";
const TEACH_KEY = "Control+Alt+S";
let stopKeyOk = false; // false when another app already owns the key

async function serverUp() {
  try { return (await fetch(APP_URL, { method: "HEAD" })).ok; } catch { return false; }
}

async function ensureServer() {
  if (await serverUp()) return;
  server = spawn("npm", ["run", "dev"], { cwd: path.join(__dirname, ".."), shell: true, stdio: "ignore", windowsHide: true });
  for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 1000));
}

// Resize while keeping the bottom-right corner (where the wave sits) in place.
function resize({ width, height }) {
  const b = win.getBounds();
  win.setBounds({ x: b.x + b.width - width, y: b.y + b.height - height, width, height });
}

// Stroll left along the bottom of the screen with a little hop, then come home. About 4 seconds.
let walking = false;
function walk() {
  if (walking) return;
  walking = true;
  const home = win.getBounds();
  const area = screen.getDisplayMatching(home).workArea;
  const far = Math.max(area.x, home.x - Math.round(area.width * 0.4));
  const start = Date.now(), ms = 4000;
  const timer = setInterval(() => {
    if (win.isDestroyed()) return clearInterval(timer);
    const t = Math.min(1, (Date.now() - start) / ms);
    const x = home.x + (far - home.x) * Math.sin(t * Math.PI); // out and back
    const y = home.y - Math.abs(Math.sin(t * Math.PI * 8)) * 10; // hops
    win.setPosition(Math.round(x), Math.round(y));
    if (t === 1) {
      clearInterval(timer);
      const b = win.getBounds(); // size may have changed mid-walk: keep the home bottom-right corner
      win.setPosition(home.x + home.width - b.width, home.y + home.height - b.height);
      walking = false;
    }
  }, 16);
}

// One screenshot of the screen Swell is on, with Swell hidden. Returned as base64 JPEG, never saved to disk.
async function look() {
  const display = screen.getDisplayMatching(win.getBounds());
  win.hide();
  await new Promise((r) => setTimeout(r, 200)); // let the window fade out first
  try {
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1280, height: 1280 } });
    const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
    if (!src) return null;
    lastShot = display.bounds; // click positions (0-1000) map onto this screen
    return src.thumbnail.toJPEG(70).toString("base64");
  } finally {
    win.show();
  }
}

// Swell's cursor: a small click-through window with an arrow and a label, gliding to where Swell wants to click.
const CURSOR_HTML = `<body style="margin:0;overflow:hidden;font:700 13px system-ui,sans-serif">
<svg width="28" height="32" viewBox="0 0 28 32"><path d="M3 3l21 11-9.5 2.5L10 27z" fill="#2f8ed0" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>
<span id="l" style="position:absolute;left:24px;top:24px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#1b3a5c;color:#fff;padding:3px 9px;border-radius:10px"></span></body>`;

function makeCursor() {
  cursor = new BrowserWindow({
    width: 340, height: 60, show: false, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
    resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  cursor.setAlwaysOnTop(true, "screen-saver");
  cursor.setIgnoreMouseEvents(true);
  cursor.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(CURSOR_HTML));
}

// Shows the cursor gliding to (nx, ny) on the last screenshot and remembers the action until the user answers.
function point(nx, ny, what, text) {
  if (!lastShot || !(nx >= 0 && nx <= 1000 && ny >= 0 && ny <= 1000)) return false;
  const x = Math.round(lastShot.x + (nx / 1000) * lastShot.width);
  const y = Math.round(lastShot.y + (ny / 1000) * lastShot.height);
  // Control characters (Enter, Tab, ...) become spaces: what the user approved is exactly what gets typed.
  pending = { x, y, text: String(text ?? "").replace(/[\p{Cc}\u2028\u2029]+/gu, " ").slice(0, 500) };
  cursor.webContents.executeJavaScript(`document.getElementById("l").textContent = ${JSON.stringify(String(what).slice(0, 80))}`);
  const from = win.getBounds(), start = Date.now();
  cursor.setPosition(from.x, from.y);
  cursor.showInactive();
  const timer = setInterval(() => {
    const t = Math.min(1, (Date.now() - start) / 600), e = 1 - (1 - t) ** 3; // ease-out
    cursor.setPosition(Math.round(from.x + (x - from.x) * e), Math.round(from.y + (y - from.y) * e));
    if (t === 1) clearInterval(timer);
  }, 16);
  return true;
}

const ACT = Buffer.from(fs.readFileSync(path.join(__dirname, "act.ps1"), "utf8"), "utf16le").toString("base64");

// Runs the approved action. Resolves "done", "password" (refused to type), "stopped", "failed" or "none".
function act() {
  if (!pending) return Promise.resolve("none");
  const p = pending;
  pending = null;
  const phys = screen.dipToScreenPoint({ x: p.x, y: p.y });
  return new Promise((resolve) => {
    child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", ACT], {
      windowsHide: true, stdio: "ignore",
      env: { ...process.env, SWELL_X: String(Math.round(phys.x)), SWELL_Y: String(Math.round(phys.y)), SWELL_TEXT: p.text },
    });
    const kill = setTimeout(() => child?.kill(), 15000);
    const finish = (result) => { clearTimeout(kill); child = null; cursor.hide(); resolve(result); };
    child.on("exit", (code, signal) => finish(signal ? "stopped" : code === 0 ? "done" : code === 3 ? "password" : "failed"));
    child.on("error", () => finish("failed")); // PowerShell couldn't start: "exit" may never come
  });
}

function cancel() { pending = null; cursor.hide(); }

// Stop key: cancels whatever Swell is about to do or doing, from any app.
function stop() {
  child?.kill();
  cancel();
  win.webContents.send("companion:stopped");
}

app.whenReady().then(async () => {
  const area = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    ...SMALL,
    x: area.x + area.width - SMALL.width - 16,
    y: area.y + area.height - SMALL.height - 8,
    frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
    resizable: false, alwaysOnTop: true, title: "Swell",
    icon: path.join(__dirname, "..", "app", "favicon.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  // Stay on the local app; open web links in the normal browser.
  for (const ev of ["will-navigate", "will-redirect"]) win.webContents.on(ev, (e, url) => { if (!isApp(url)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  // Electron grants every permission by default. Allow only the microphone, only for Swell's own page.
  win.webContents.session.setPermissionRequestHandler((_wc, perm, cb, d) =>
    cb(perm === "media" && isApp(d.requestingUrl) && (d.mediaTypes ?? []).every((t) => t === "audio")));

  // Only Swell's own page may ask for these (screenshots most of all).
  ipcMain.on("companion:open", (e, open) => { if (fromApp(e)) resize(open ? BIG : SMALL); });
  ipcMain.on("companion:walk", (e) => { if (fromApp(e)) walk(); });
  ipcMain.handle("companion:look", (e) => (fromApp(e) ? look() : null));
  ipcMain.handle("companion:point", (e, a) => (fromApp(e) ? point(Number(a?.x), Number(a?.y), a?.what ?? "", a?.text) : false));
  ipcMain.handle("companion:act", (e) => (fromApp(e) ? act() : "none"));
  ipcMain.on("companion:cancel", (e) => { if (fromApp(e)) cancel(); });
  makeCursor();
  win.on("closed", () => app.quit()); // the cursor window would otherwise keep the app alive
  stopKeyOk = globalShortcut.register(STOP_KEY, stop);
  if (!stopKeyOk) console.warn(`Stop key ${STOP_KEY} is taken by another app; the chat will say so.`);
  ipcMain.handle("companion:stop-key", (e) => fromApp(e) && stopKeyOk);
  // Teach mode: Ctrl+Alt+S = "I did a step, write it down". Held only while teaching, so other apps keep it otherwise.
  ipcMain.handle("companion:teach", (e, on) => {
    if (!fromApp(e)) return false;
    globalShortcut.unregister(TEACH_KEY);
    return on ? globalShortcut.register(TEACH_KEY, () => win.webContents.send("companion:teach-step")) : true;
  });
  ipcMain.handle("companion:pick-folder", async (e) => {
    if (!fromApp(e)) return null;
    const r = await dialog.showOpenDialog(win, { title: "Share a folder with Swell", properties: ["openDirectory"] });
    return r.canceled ? null : r.filePaths[0];
  });

  await ensureServer();
  win.loadURL(APP_URL);
});

app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("quit", () => {
  if (server) try { execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: "ignore" }); } catch {}
});
