const { tr } = require("./locale.cjs");
const { spawn } = require("node:child_process");
// keep: for line-based output, the lines worth holding in memory.
function run(file, args, cwd, input, signal, ok = [0], keep) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    for (const k of Object.keys(env))
      if (
        /^(CODEX_|CLAUDECODE|CLAUDE_CODE_ENTRYPOINT|ELECTRON_|NODE_OPTIONS|NODE_CHANNEL_FD)/.test(
          k,
        ) &&
        k !== "CODEX_HOME"
      )
        delete env[k];
    const p = spawn(file, args, { cwd, env, detached: true });
    let out = "",
      err = "",
      rest = "",
      failure;
    const terminate = () => {
      try {
        process.kill(-p.pid, "SIGTERM");
      } catch {}
      setTimeout(() => {
        if (p.exitCode === null && p.signalCode === null)
          try {
            process.kill(-p.pid, "SIGKILL");
          } catch {}
      }, 1800).unref();
    };
    const timeout = setTimeout(() => {
      failure = tr("Zaman aşımı");
      terminate();
    }, 1200000);
    signal.addEventListener("abort", terminate, { once: true });
    p.stdout.setEncoding("utf8");
    p.stderr.setEncoding("utf8");
    p.stdout.on("data", (s) => {
      if (failure) return;
      if (keep) {
        const lines = (rest + s).split("\n");
        rest = lines.pop();
        s = lines
          .filter(keep)
          .map((line) => line + "\n")
          .join("");
      }
      out += s;
      if (out.length + rest.length > 8e6) {
        failure = tr("Çıktı sınırı aşıldı");
        terminate();
      }
    });
    p.stderr.on("data", (s) => (err = (err + s).slice(-3000)));
    p.stdin.on("error", () => {});
    p.stdin.end(input);
    p.on("error", (e) => (failure = e.message));
    p.on("close", (code) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", terminate);
      if (keep?.(rest)) out += rest;
      if (signal.aborted) return reject(Error(tr("İptal edildi")));
      if (failure || !ok.includes(code))
        return reject(
          Object.assign(
            Error(failure || err || out.slice(-1000) || tr("Çıkış ") + code),
            { out: out.trim() },
          ),
        );
      resolve(out.trim());
    });
  });
}
module.exports = { run };
