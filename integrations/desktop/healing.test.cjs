const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Team } = require("./team.cjs");
const { orchestrate } = require("./orchestrator.cjs");
const { verify, route, confirmed } = require("./healing.cjs");
for (const owner of ["codex", "claude"])
  test("real Radar routes a unittest regression to " + owner, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-repair-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cwd = path.join(dir, "repo");
    fs.mkdirSync(cwd);
    const git = (...args) =>
      require("node:child_process")
        .execFileSync("git", args, { cwd })
        .toString()
        .trim();
    git("init", "-q", "-b", "main");
    for (const name of ["codex", "claude"]) {
      fs.writeFileSync(path.join(cwd, name + ".py"), "x=1\n");
      fs.writeFileSync(
        path.join(dir, name),
        `#!/bin/sh
prompt=$(cat)
case "$*" in
*--output-schema*) echo '{"codex":"one","claude":"two","contract":"both"}';;
*read-only*) echo reviewed;;
*) case "$prompt" in
*'REPAIR ONLY'*'test_val'*) echo 'x=3' > ${name}.py;;
*) echo 'x=${name === owner ? 2 : 3}' > ${name}.py;;
esac
echo '{"result":"done"}';;
esac
`,
        { mode: 0o755 },
      );
    }
    fs.writeFileSync(
      path.join(cwd, "test_value.py"),
      "import unittest, codex, claude\nclass Test(unittest.TestCase):\n def test_val(self): self.assertTrue(codex.x%2 and claude.x%2)\n",
    );
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.org",
      "commit",
      "-qm",
      "initial",
    );
    const log = [];
    const result = await orchestrate({
      cwd,
      tests: true,
      task: "odd",
      team: new Team(() => {}),
      ids: [1, 2],
      signal: new AbortController().signal,
      emit: (k, m) => {
        if (k === "gate") log.push(m);
      },
      binary: (n) => (n === "node" ? process.execPath : path.join(dir, n)),
      baseDir: path.join(dir, "trees"),
    });
    assert.equal(result, "pass", log.join("\n").slice(0, 750));
    assert.ok(log.some((m) => m.includes("→ " + owner)));
    assert.equal(log.filter((m) => m.includes("→")).length, 1);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-list", "--count", "HEAD"), "1");
  });
const execution = {
  selection_id: "x",
  status: "failed",
  command: ["test"],
  observation: { tests_run: 1, tests_failed: 1 },
};
const trace = {
  selection_id: "x",
  command: ["test"],
  evidence: "observed_test",
  outcome: "isolated",
  reproducing: [[0]],
  runs: [{ branches: [], status: "passed" }],
};
const failure = {
  gate: { verdict: "fail" },
  executions: [execution],
  inputs: ["b", "a"],
  observed_attributions: [trace],
};
test("ambiguous, preexisting and unverified failures are not assigned", () => {
  for (const overrides of [
    { reproducing: [[0, 1]] },
    { reproducing: [[0], [1]] },
    { runs: [] },
    { outcome: "incomplete" },
  ])
    assert.equal(
      route(
        { ...failure, observed_attributions: [{ ...trace, ...overrides }] },
        ["a", "b"],
      ).size,
      0,
    );
});
test("bounded retry and no false pass if tests disappear", async () => {
  for (const missing of [true, false]) {
    let checks = 0,
      repairs = 0;
    const result = await verify({
      refs: ["a", "b"],
      limit: 2,
      workers: ["codex", "claude"],
      signal: new AbortController().signal,
      emit: () => {},
      check: async () =>
        ++checks > 1 && missing ? { gate: { verdict: "pass" } } : failure,
      repair: async (i) => {
        assert.equal(i, 1);
        repairs++;
        return "b";
      },
    });
    assert.equal(result.verdict, missing ? "blocked" : "fail");
    assert.equal(repairs, missing ? 1 : 2);
    assert.equal(checks, repairs + 1);
  }
});
