const { tr } = require("./locale.cjs");
const { ipcMain, dialog } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const pty = require("node-pty");
const dirs = [
  ...process.env.PATH.split(":"),
  path.join(os.homedir(), ".local/bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/Applications/Codex.app/Contents/Resources",
  "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS",
].filter(path.isAbsolute);
function binary(name) {
  return dirs
    .map((d) => path.join(d, name))
    .find((f) => {
      try {
        fs.accessSync(f, fs.constants.X_OK);
        return fs.statSync(f).isFile();
      } catch {
        return false;
      }
    });
}
module.exports = (win, allowed) => {
  const { prepare, Team, options } = require("./team.cjs");
  const { agents } = require("./agents.cjs");
  const team = new Team((msg) => win.webContents.send("note", msg));
  win.on("closed", () => {
    for (const id of team.members.keys()) team.leave(id);
  });
  const live = new Map();
  let next = 0,
    job;
  const { history, check, git } = require("./library.cjs");
  const file = path.join(
    require("electron").app.getPath("userData"),
    "jobs.json",
  );
  let log;
  try {
    log = history(file);
  } catch {
    dialog.showErrorBox(
      "Dalora",
      tr("Geçmiş okunamadı. Bu oturumda kayıt yapılmayacak."),
    );
  }
  const save = () => {
    try {
      log?.save();
    } catch {
      log = null;
      dialog.showErrorBox("Dalora", tr("Görev geçmişi kaydedilemedi."));
    }
  };
  ipcMain.handle("history", () => log?.entries || []);
  ipcMain.handle("erase", () => {
    if (job || !log) return false;
    log.entries.length = 0;
    save();
    return !!log;
  });
  ipcMain.handle("remove-tree", async (_, dir) => {
    try {
      if (!allowed.has(dir) || job || live.size)
        throw Error(tr("Önce görevleri ve terminal oturumlarını kapat."));
      const { base, branch } = await check(dir);
      if (
        dialog.showMessageBoxSync(win, {
          message: tr("Çalışma dizini kaldırılsın mı?"),
          detail: dir + "\n" + branch + tr(" dalı ve commit’leri korunur."),
          buttons: [tr("Vazgeç"), tr("Kaldır")],
          cancelId: 0,
        }) !== 1
      )
        return tr("İptal edildi.");
      await check(dir);
      await git(base, "worktree", "remove", dir);
    } catch (e) {
      return e.message;
    }
  });
  ipcMain.on("abort-job", () => job?.abort());
  ipcMain.on("agents", (event) => {
    event.returnValue = Object.fromEntries(
      Object.entries(agents).map(([name, { title, lead, file }]) => [
        name,
        { title, lead: Boolean(lead), installed: Boolean(binary(file)) },
      ]),
    );
  });
  ipcMain.handle("orchestrate", async (_, cwd, task, workers, opts) => {
    if (
      job ||
      !allowed.has(cwd) ||
      typeof task !== "string" ||
      !task.trim() ||
      task.length > 10000
    )
      return {
        error: tr(
          "Görev veya çalışma dizini geçersiz ya da görev zaten çalışıyor.",
        ),
      };
    job = new AbortController();
    let entry;
    try {
      entry = log?.begin(task, cwd);
    } catch {
      log = null;
      dialog.showErrorBox("Dalora", tr("Görev geçmişi kaydedilemedi."));
    }

    try {
      const verdict = await require("./orchestrator.cjs").orchestrate({
        cwd,
        task,
        workers,
        tests: opts?.tests === true,
        heal: opts?.heal === true,
        relay: opts?.relay === true,
        signal: job.signal,
        team,
        binary,
        ids: [].concat(workers).map(() => ++next),
        emit: (k, m, taker) => {
          if (entry) {
            entry.events.push(k + " · " + m.slice(0, 4500));
            save();
          }
          if (!win.isDestroyed()) win.webContents.send("progress", k, m, taker);
        },
      });
      if (entry) entry.status = verdict;
      return { verdict };
    } catch (e) {
      if (entry) entry.status = job.signal.aborted ? "cancelled" : "error";
      return {
        error: job.signal.aborted
          ? tr("İptal edildi. Oluşturulmuş çalışma dizinleri korundu.")
          : e.message,
      };
    } finally {
      save();
      job = null;
    }
  });
  const send = (...args) => {
    if (!win.isDestroyed()) win.webContents.send("terminal", ...args);
  };
  function close(id) {
    const p = live.get(id);
    if (!p) return;
    p.kill("SIGHUP");
    setTimeout(() => {
      if (live.get(id) === p) p.kill("SIGKILL");
    }, 1500).unref();
  }
  ipcMain.handle("launch", async (_, name, cwd, isolate) => {
    if (!Object.hasOwn(agents, name) || !allowed.has(cwd))
      return { error: tr("Geçerli bir çalışma dizini seç.") };
    const file = binary(agents[name].file);
    if (!file)
      return {
        error:
          agents[name].title + tr(" bulunamadı. CLI kurulumunu kontrol et."),
      };
    const id = ++next;
    let info;
    try {
      const node = binary("node");
      if (!node) throw Error(tr("Node.js bulunamadı"));
      const helper = path.join(
        __dirname,
        "node_modules/node-pty/prebuilds",
        process.platform + "-" + process.arch,
        "spawn-helper",
      );
      if (
        process.platform === "darwin" &&
        fs.existsSync(helper) &&
        !(fs.statSync(helper).mode & 64)
      )
        fs.chmodSync(helper, 0o755);
      const env = {
        ...process.env,
        PATH: dirs.join(":"),
        TERM: "xterm-256color",
        COLORTERM: "truecolor",
      };
      for (const k of Object.keys(env))
        if (
          /^(CODEX_|CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|ELECTRON_|NODE_OPTIONS|NODE_CHANNEL_FD)/.test(
            k,
          ) &&
          k !== "CODEX_HOME"
        )
          delete env[k];
      info = await prepare(
        cwd,
        name,
        isolate === true,
        process.argv.includes("--session-smoke")
          ? path.join(os.tmpdir(), "radar-smoke-trees")
          : undefined,
      );
      if (win.isDestroyed()) throw Error(tr("Kapalı"));
      const socket = await team.join({ ...info, id, name });
      if (win.isDestroyed()) throw Error(tr("Kapalı"));
      cwd = info.cwd;
      const p = pty.spawn(file, options(name, node, socket), {
        cwd,
        env,
        cols: 100,
        rows: 30,
        name: "xterm-256color",
      });

      live.set(id, p);
      p.onData((data) => send(id, "data", data));
      p.onExit(({ exitCode }) => {
        team.leave(id);
        live.delete(id);
        send(id, "exit", exitCode);
      });
      return { id, ...info };
    } catch (e) {
      team.leave(id);
      return {
        error:
          e.message +
          (isolate && info ? tr(" · Oluşan dizin: ") + info.cwd : ""),
      };
    }
  });
  ipcMain.on("control", (_, id, op, a, b) => {
    const p = live.get(id);
    if (!p) return;
    if (op === "input" && typeof a === "string") p.write(a);
    if (
      op === "size" &&
      [a, b].every((n) => Number.isInteger(n) && n > 0 && n < 2000)
    )
      p.resize(a, b);
    if (op === "stop") close(id);
  });

  win.webContents.on("before-input-event", (e, k) => {
    if (
      ((k.meta || k.control) && k.key.toLowerCase() === "r") ||
      k.key === "F5"
    )
      e.preventDefault();
  });
  win.on("close", (e) => {
    if (
      (job || live.size) &&
      dialog.showMessageBoxSync(win, {
        type: "question",
        message: job
          ? tr("Çalışan görev ve açık oturumlar durdurulsun mu?")
          : live.size + tr(" açık oturum durdurulsun mu?"),
        buttons: [tr("Vazgeç"), tr("Durdur ve çık")],
        cancelId: 0,
      }) !== 1
    ) {
      e.preventDefault();
      return;
    }
    job?.abort();
    for (const id of live.keys()) close(id);
  });
  win.webContents.on("render-process-gone", () => {
    job?.abort();
    for (const id of live.keys()) close(id);
  });
};
