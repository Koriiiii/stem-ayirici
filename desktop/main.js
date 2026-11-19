"use strict";
/**
 * Stem Ayırıcı – Electron shell.
 *
 * 1. Starts the Python backend (FastAPI + Demucs) on a free localhost port.
 *    - packaged: resources/backend/stem-backend(.exe)  (PyInstaller build)
 *    - dev:      python backend/run_server.py           (STEM_PYTHON or backend/.venv)
 * 2. Shows a loading screen until /api/health answers, then opens the UI
 *    served by that same backend (resources/frontend).
 */
const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const net = require("net");
const path = require("path");

const IS_WIN = process.platform === "win32";
const ROOT = path.resolve(__dirname, "..");

let backend = null;
let backendLog = null;
let mainWindow = null;
let quitting = false;

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function health(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: "/api/health", timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

function backendCommand(port) {
  const args = ["--port", String(port)];
  if (app.isPackaged) {
    const exe = path.join(process.resourcesPath, "backend", IS_WIN ? "stem-backend.exe" : "stem-backend");
    return { cmd: exe, args, cwd: path.dirname(exe) };
  }
  const venvPy = path.join(ROOT, "backend", ".venv", IS_WIN ? "Scripts/python.exe" : "bin/python");
  const py = process.env.STEM_PYTHON || (fs.existsSync(venvPy) ? venvPy : IS_WIN ? "python" : "python3");
  return { cmd: py, args: [path.join(ROOT, "backend", "run_server.py"), ...args], cwd: path.join(ROOT, "backend") };
}

function startBackend(port) {
  const userData = app.getPath("userData");
  fs.mkdirSync(userData, { recursive: true });
  backendLog = fs.createWriteStream(path.join(userData, "backend.log"), { flags: "w" });

  const res = app.isPackaged ? process.resourcesPath : ROOT;
  const env = {
    ...process.env,
    PYTHONUNBUFFERED: "1",
    PYTHONUTF8: "1",
    STEM_DATA_DIR: path.join(userData, "data"),
    STEM_STATIC_DIR: app.isPackaged ? path.join(res, "frontend") : path.join(ROOT, "frontend", "out"),
  };
  // Bundled model weights → works fully offline. In dev the normal torch cache is used.
  const bundledModels = app.isPackaged ? path.join(res, "models") : path.join(ROOT, "models");
  if (fs.existsSync(bundledModels)) env.TORCH_HOME = bundledModels;

  const { cmd, args, cwd } = backendCommand(port);
  backendLog.write(`# ${cmd} ${args.join(" ")}\n`);
  backend = spawn(cmd, args, { cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  backend.stdout.pipe(backendLog, { end: false });
  backend.stderr.pipe(backendLog, { end: false });
  backend.on("error", (err) => backendLog.write(`# spawn error: ${err.message}\n`));
  backend.on("exit", (code, sig) => {
    backendLog.write(`\n# backend exited (code=${code}, signal=${sig})\n`);
    backend = null;
    if (!quitting) {
      dialog.showErrorBox(
        "Stem Ayırıcı",
        `Yapay zeka motoru beklenmedik şekilde kapandı.\n\nKayıt dosyası:\n${path.join(userData, "backend.log")}`,
      );
      app.quit();
    }
  });
}

function stopBackend() {
  if (!backend) return;
  const pid = backend.pid;
  try {
    if (IS_WIN) spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { windowsHide: true });
    else backend.kill("SIGTERM");
  } catch (_) {
    /* already gone */
  }
  backend = null;
}

async function waitForBackend(port, timeoutMs = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (!backend) return false;
    if (await health(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: "#07080b",
    title: "Stem Ayırıcı",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, "loading.html"));
  mainWindow.on("closed", () => (mainWindow = null));

  // External links open in the default browser; dropped files must not navigate the window away.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("http://127.0.0.1:") && !url.startsWith("file://")) e.preventDefault();
    if (url.startsWith("file://") && !url.endsWith("loading.html")) e.preventDefault();
  });
}

async function boot() {
  createWindow();
  let port;
  try {
    port = await freePort();
    startBackend(port);
  } catch (err) {
    dialog.showErrorBox("Stem Ayırıcı", `Motor başlatılamadı:\n${err.message}`);
    return app.quit();
  }

  if (await waitForBackend(port)) {
    if (mainWindow) mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  } else if (!quitting && backend) {
    dialog.showErrorBox(
      "Stem Ayırıcı",
      `Yapay zeka motoru zamanında hazır olmadı.\n\nKayıt dosyası:\n${path.join(app.getPath("userData"), "backend.log")}`,
    );
    app.quit();
  }
}

app.whenReady().then(boot);
app.on("before-quit", () => {
  quitting = true;
  stopBackend();
});
app.on("window-all-closed", () => app.quit());
process.on("exit", stopBackend);
