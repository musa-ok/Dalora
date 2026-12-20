const { tr } = require("./locale.cjs");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const git = async (cwd, ...args) =>
  (await exec("git", ["-C", cwd, ...args], { timeout: 20000 })).stdout.trim();
async function check(
  dir,
  root = path.join(os.homedir(), ".radar-desk", "worktrees"),
) {
  const slug = path.basename(dir);
  if (
    !/^(codex|claude|antigravity)-[a-f0-9]{8}-[a-f0-9]$/.test(slug) ||
    path.dirname(fs.realpathSync(dir)) !== fs.realpathSync(root) ||
    fs.lstatSync(dir).isSymbolicLink()
  )
    throw Error(
      tr("Yalnızca uygulamanın oluşturduğu çalışma dizinleri kaldırılabilir."),
    );
  const branch = await git(dir, "branch", "--show-current");
  if (
    branch !== "radar/" + slug ||
    (await git(dir, "status", "--porcelain", "--ignored"))
  )
    throw Error(tr("Dizin temiz değil veya dal değişti. İşlem durduruldu."));
  const common = await git(
    dir,
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  );
  if (!common.endsWith("/.git")) throw Error(tr("Ana depo doğrulanamadı."));
  return { base: path.dirname(common), branch };
}
function history(file) {
  let entries = [];
  if (fs.existsSync(file)) {
    entries = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(entries)) throw Error(tr("Geçmiş okunamadı"));
    entries.forEach((e) => {
      if (e.status === "running") e.status = "interrupted";
    });
  }
  function save() {
    fs.writeFileSync(file + ".tmp", JSON.stringify(entries), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
  }
  return {
    entries,
    save,
    begin(task, cwd) {
      const e = { time: Date.now(), task, cwd, status: "running", events: [] };
      entries.unshift(e);
      entries.splice(50);
      save();
      return e;
    },
  };
}
module.exports = { check, history, git };
