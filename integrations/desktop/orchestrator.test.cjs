const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { orchestrate } = require("./orchestrator.cjs");
const { Team } = require("./team.cjs");
for (const mode of ["clean", "conflict", "empty", "cancel"])
  test(mode, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-job-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cwd = path.join(dir, "main");
    fs.mkdirSync(cwd);
    const git = (...args) =>
      require("node:child_process")
        .execFileSync("git", args, { cwd })
        .toString()
        .trim();
    git("init", "-q", "-b", "main");
    fs.writeFileSync(path.join(cwd, "base"), "initial\n");
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.org",
      "commit",
      "-qm",
      "start",
    );
    for (const name of ["codex", "claude"]) {
      fs.writeFileSync(
        path.join(dir, name),
        `#!/bin/sh
cat >/dev/null
case "$*" in
*--output-schema*) echo '{"codex":"one","claude":"two","contract":"both"}';;
*read-only*) echo reviewed;;
*) ${mode === "empty" ? "true" : "echo " + name + " > " + (mode === "conflict" ? "base" : name + ".txt")}
echo '{"result":"done"}';;
esac
`,
        { mode: 0o755 },
      );
    }
    const controller = new AbortController();
    const messages = [];
    const result = orchestrate({
      cwd,
      task: "test",
      signal: controller.signal,
      team: new Team(() => {}),
      ids: [1, 2],
      emit: (k, m) => {
        messages.push(m);
        if (mode === "cancel") controller.abort();
      },
      binary: (n) => (n === "node" ? process.execPath : path.join(dir, n)),
      baseDir: path.join(dir, "trees"),
    });
    if (mode === "empty" || mode === "cancel")
      await assert.rejects(result, mode === "empty" ? /Dosya/ : /abort/i);
    else {
      const verdict = await result;
      assert.equal(verdict, mode === "conflict" ? "fail" : "pass");
      assert.ok(messages.includes("reviewed"));
    }
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-list", "--count", "HEAD"), "1");
  });
