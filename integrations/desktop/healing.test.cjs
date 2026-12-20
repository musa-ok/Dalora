const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Team } = require("./team.cjs");
const { orchestrate } = require("./orchestrator.cjs");
const { verify, route, confirmed } = require("./healing.cjs");
// tired: this agent runs out of quota when it is asked for the repair.
for (const [owner, names, tired] of [
  ["codex", ["codex", "claude"]],
  ["codex", ["codex", "claude"], "codex"],
  ["claude", ["codex", "claude"]],
  ["antigravity", ["codex", "claude", "antigravity"]],
])
  test(`real Radar routes a unittest regression to ${owner}${tired ? ", which hands it over" : ""}`, async (t) => {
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
    for (const name of names) {
      fs.writeFileSync(path.join(cwd, name + ".py"), "x=1\n");
      fs.writeFileSync(
        path.join(dir, name === "antigravity" ? "agy" : name),
        `#!/bin/sh
prompt=$(cat)
part=$(printf %s "$prompt" | sed -n 's/.*call you [\\]*"\\([a-z]*\\).*/\\1/p')
case "$*" in
*--output-schema*) echo '{"codex":"one","claude":"two","antigravity":"three","contract":"all"}';;
*read-only*) echo reviewed;;
login*|auth*) ;;
*) case "$prompt" in
*'REPAIR ONLY'*'test_val'*) ${name === tired ? 'echo "ERROR: You\'ve hit your usage limit." >&2; exit 1' : "echo 'x=3' > $part.py"};;
*) echo 'x=${name === owner ? 2 : 3}' > ${name}.py;;
esac
echo '${name === "antigravity" ? '{"event":"result","result":{"status":"SUCCESS"}}' : '{"result":"done"}'}';;
esac
`,
        { mode: 0o755 },
      );
    }
    fs.writeFileSync(
      path.join(cwd, "test_value.py"),
      `import unittest, ${names}\nclass Test(unittest.TestCase):\n def test_val(self): self.assertTrue(${names.map((n) => n + ".x%2").join(" and ")})\n`,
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
    const log = [],
      takers = [];
    const result = await orchestrate({
      cwd,
      tests: true,
      task: "odd",
      team: new Team(() => {}),
      workers: names,
      relay: Boolean(tired),
      ids: [1, 2, 3],
      signal: new AbortController().signal,
      emit: (k, m, taker) => {
        if (k === "gate") log.push(m);
        if (taker) takers.push(k + " → " + taker);
      },
      binary: (n) => (n === "node" ? process.execPath : path.join(dir, n)),
      baseDir: path.join(dir, "trees"),
    });
    assert.equal(result, "pass", log.join("\n").slice(0, 750));
    assert.ok(log.some((m) => m.includes("→ " + owner)));
    assert.equal(log.filter((m) => m.includes("→")).length, 1);
    assert.deepEqual(
      takers,
      tired ? ["codex → Claude Code", "review → Claude Code"] : [],
    );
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
