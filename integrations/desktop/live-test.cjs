const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  { execFileSync, spawnSync } = require("node:child_process");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "duet-")),
  cwd = path.join(dir, "sample");
fs.mkdirSync(cwd);
function git(...args) {
  return execFileSync("git", args, { cwd }).toString().trim();
}
git("init", "-q", "-b", "main");
// Optional: the agents to test, for example claude,antigravity or claude,claude-2
const workers = (process.argv[2] || "codex,claude").split(",");
const sums = { add: 5, multiply: 6, subtract: -1 };
const names = Object.keys(sums).slice(0, workers.length);
for (const name of names)
  fs.writeFileSync(
    path.join(cwd, name + ".py"),
    "def " + name + "(a,b): return None\n",
  );
fs.writeFileSync(
  path.join(cwd, "test_calc.py"),
  "import unittest," +
    names +
    "\nclass Calc(unittest.TestCase):\n def test_values(self):\n" +
    names
      .map((n) => `  self.assertEqual(${n}.${n}(2,3),${sums[n]})\n`)
      .join(""),
);
git("add", ".");
git(
  "-c",
  "user.name=Demo",
  "-c",
  "user.email=demo@localhost",
  "commit",
  "-qm",
  "baseline",
);
console.log(dir);
require("./orchestrator.cjs")
  .orchestrate({
    cwd,
    workers,
    task:
      "Implement one function per agent, each returning the arithmetic result: " +
      names.map((n, i) => `${n} in ${n}.py (${workers[i]} only)`).join(", ") +
      ". Only edit these functions. Existing tests sufficient.",
    tests: true,
    heal: true,
    signal: AbortSignal.timeout(300000),
    emit: (k, m) => console.log(k, m.slice(0, 250)),
    team: new (require("./team.cjs").Team)(() => {}),
    binary: (n) => spawnSync("which", [n]).stdout.toString().trim(),
    ids: [1, 2, 3],
    baseDir: path.join(dir, "trees"),
  })
  .then((v) => {
    console.log(v);
    if (v !== "pass") process.exitCode = 1;
  })
  .catch((e) => {
    console.log(e.message.slice(-600));
    process.exitCode = 1;
  });
