const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  { execFileSync } = require("node:child_process");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "duet-")),
  cwd = path.join(dir, "sample");
fs.mkdirSync(cwd);
function git(...args) {
  return execFileSync("git", args, { cwd }).toString().trim();
}
git("init", "-q", "-b", "main");
for (const name of ["add", "multiply"])
  fs.writeFileSync(
    path.join(cwd, name + ".py"),
    "def " + name + "(a,b): return None\n",
  );
fs.writeFileSync(
  path.join(cwd, "test_calc.py"),
  "import unittest,add,multiply\nclass Calc(unittest.TestCase):\n def test_values(self):\n  self.assertEqual(add.add(2,3),5)\n  self.assertEqual(multiply.multiply(2,3),6)\n",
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
    task: "Implement add in add.py (Codex only) and multiply in multiply.py (Claude only), each returning the arithmetic result. Only edit these two functions. Existing tests sufficient.",
    tests: true,
    heal: true,
    signal: AbortSignal.timeout(300000),
    emit: (k, m) => console.log(k, m.slice(0, 250)),
    team: new (require("./team.cjs").Team)(() => {}),
    binary: (n) => execFileSync("which", [n]).toString().trim(),
    ids: [1, 2],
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
