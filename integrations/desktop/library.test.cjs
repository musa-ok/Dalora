const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { history, check, git } = require("./library.cjs");
const { prepare } = require("./team.cjs");
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dalora-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("history reloads, caps entries, distinguishes interrupted runs and clears", (t) => {
  const file = path.join(temp(t), "jobs.json");
  const db = history(file);
  for (let i = 0; i < 51; i++) db.begin("test " + i, "repo").status = "pass";
  db.begin("last", "repo");
  const reopened = history(file);
  assert.equal(reopened.entries.length, 50);
  assert.equal(reopened.entries[1].status, "pass");
  assert.equal(reopened.entries[0].status, "interrupted");
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  reopened.entries.length = 0;
  reopened.save();
  assert.deepEqual(history(file).entries, []);
});
test("worktree removal rejects unmanaged, dirty and ignored files, preserves branch", async (t) => {
  const dir = temp(t),
    trees = path.join(dir, "trees"),
    root = path.join(dir, "repo");
  fs.mkdirSync(root);
  await git(root, "init", "-b", "main");
  fs.writeFileSync(path.join(root, ".gitignore"), "*.local\n");
  await git(root, "add", ".");
  await git(
    root,
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "commit",
    "-m",
    "start",
  );
  const a = await prepare(root, "codex", true, trees);
  await assert.rejects(check(root, trees));
  for (const f of ["a.local", "b.txt", ".gitignore"]) {
    fs.appendFileSync(path.join(a.cwd, f), "user change");
    await assert.rejects(check(a.cwd, trees));
    if (f === ".gitignore") fs.writeFileSync(path.join(a.cwd, f), "*.local\n");
    else fs.unlinkSync(path.join(a.cwd, f));
  }
  const c = await prepare(root, "antigravity", true, trees);
  assert.match((await check(c.cwd, trees)).branch, /^radar\/antigravity-/);
  const { base, branch } = await check(a.cwd, trees);
  await git(base, "worktree", "remove", a.cwd);
  assert.equal(
    await git(base, "rev-parse", branch),
    await git(root, "rev-parse", "HEAD"),
  );
});
