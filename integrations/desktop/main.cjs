const { tr } = require("./locale.cjs");
const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const path = require("node:path");
process.env.PATH = [
  process.env.PATH,
  "/opt/homebrew/bin",
  "/usr/local/bin",
].join(":");
const root = path.resolve(__dirname, "../..");
const allowed = new Set();
let win,
  child,
  repo = process.env.RADAR_DESK_ROOT || (app.isPackaged ? null : root),
  dirty = false;
function stop() {
  const old = child;
  child = null;
  old?.kill();
}
function watch() {
  stop();
  if (!repo) {
    win.webContents.send("event", { repo: tr("Proje seç"), type: "starting" });
    return;
  }
  const send = (data) =>
    win.webContents.send("event", { repo, dirty, ...data });
  allowed.clear();
  send({ type: "starting" });
  const p = (child = spawn(
    require("./engine.cjs"),
    ["watch", "--jsonl", ...(dirty ? ["--include-dirty"] : [])],
    { cwd: repo, stdio: ["ignore", "pipe", "pipe"] },
  ));
  let errors = "";
  p.stderr.on("data", (b) => (errors = (errors + b).slice(-3000)));
  const fail = (error) => {
    if (child !== p) return;
    stop();
    send({ type: "error", error });
  };
  p.on("error", (e) => fail(e.message));
  p.on("close", () => fail(errors || tr("Radar durdu")));
  createInterface({ input: p.stdout }).on("line", (line) => {
    if (child !== p) return;
    try {
      const data = JSON.parse(line);
      if (data.state?.value?.worktrees) {
        allowed.clear();
        for (const t of data.state.value.worktrees) allowed.add(t.path);
      }
      send(data);
    } catch {
      fail(tr("Radar çıktısı okunamadı"));
    }
  });
}
app.whenReady().then(() => {
  ipcMain.on("words", (event) => (event.returnValue = require("./en.json")));
  const lang = require("./locale.cjs");
  const file = path.join(app.getPath("userData"), "language");
  const fs = require("node:fs");
  try {
    lang.set(fs.readFileSync(file, "utf8"));
  } catch {
    lang.set(app.getLocale().startsWith("tr") ? "tr" : "en");
  }
  ipcMain.on("language", (event, value) => {
    if (["en", "tr"].includes(value)) {
      lang.set(value);
      try {
        fs.writeFileSync(file, value, { mode: 0o600 });
      } catch {
        dialog.showErrorBox("Dalora", "Language setting could not be saved.");
      }
    }
    event.returnValue = lang.get();
  });
  win = new BrowserWindow({
    width: 1300,
    height: 840,
    minWidth: 990,
    minHeight: 600,
    backgroundColor: "#101318",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.session.setPermissionRequestHandler((_, __, done) =>
    done(false),
  );
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  ipcMain.on("choose", async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      properties: ["openDirectory"],
    });
    if (filePaths.length && !win.isDestroyed()) {
      repo = filePaths[0];
      dirty = false;
      watch();
    }
  });
  ipcMain.on("watch", (_, include) => {
    dirty = include === true;
    watch();
  });
  require("./sessions.cjs")(win, allowed);
  win.on("closed", stop);
  win.webContents.on("did-finish-load", () => {
    watch();
    if (!repo) win.webContents.executeJavaScript("desk.choose()");
  });
  if (!app.isPackaged && process.argv.includes("--session-smoke")) {
    win.webContents.once("did-finish-load", async () => {
      let result = 0;
      try {
        await require("./smoke.cjs")(win);
      } catch (e) {
        console.error(e);
        result = 1;
        await win.webContents
          .executeJavaScript("sessions.forEach(s=>desk.control(s.id,'stop'))")
          .catch(() => {});
        await new Promise((r) => setTimeout(r, 2000));
      }
      stop();
      app.exit(result);
    });
  }
  win.loadFile(path.join(__dirname, "index.html"));
  if (process.argv.includes("--smoke")) {
    setTimeout(async () => {
      const body = await win.webContents.executeJavaScript(
        "document.getElementById('project').click(); document.body.innerText",
      );
      console.log(body.slice(0, 900));
      stop();
      app.exit(
        body.includes("one") && body.includes("two") && body.includes("FAIL")
          ? 0
          : 1,
      );
    }, 6000);
  }
});
app.on("window-all-closed", () => app.quit());
