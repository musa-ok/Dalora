const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { limits, refusals } = require("./agents.cjs");
const { orchestrate } = require("./orchestrator.cjs");
const { Team } = require("./team.cjs");
function temp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agy-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
// A repository with an uncommitted edit, plus stand-ins for the three CLIs.
// The agy replies copy what agy 1.6.1 prints.
function fixture(t, { agy = { status: "SUCCESS", response: "done" }, exit = 0 }) {
  const dir = temp(t),
    cwd = path.join(dir, "main"),
    log = path.join(dir, "calls");
  fs.mkdirSync(cwd);
  const git = (...args) =>
    require("node:child_process")
      .execFileSync("git", args, { cwd })
      .toString()
      .trim();
  git("init", "-q", "-b", "main");
  fs.writeFileSync(path.join(cwd, "base"), "initial\n");
  git("add", ".");
  const author = ["-c", "user.name=Test", "-c", "user.email=test@example.org"];
  git(...author, "commit", "-qm", "start");
  fs.writeFileSync(path.join(cwd, "base"), "not committed\n");
  const stub = (name, body) =>
    fs.writeFileSync(
      path.join(dir, name),
      `#!${process.execPath}
const fs = require("fs"), args = process.argv.slice(2);
const say = (o) => fs.writeSync(1, JSON.stringify(o) + "\\n");
const input = fs.readFileSync(0, "utf8");
const seen = fs.existsSync("base") && fs.readFileSync("base", "utf8");
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ name: "${name}", args, input, seen }) + "\\n");
${body}`,
      { mode: 0o755 },
    );
  stub(
    "codex",
    `if (args.includes("--output-schema")) say({ codex: "zero", claude: "one", antigravity: "two", contract: "all" });
else if (args.includes("read-only")) fs.writeSync(1, "reviewed by codex");
else { fs.writeFileSync("codex.txt", "1"); fs.writeSync(1, "done"); }`,
  );
  stub(
    "claude",
    `if (args.includes("--json-schema")) say({ structured_output: { claude: "one", antigravity: "two", contract: "both" } });
else if (args.includes("acceptEdits")) { fs.writeFileSync("claude.txt", "1"); say({ result: "done" }); }
else say({ result: "reviewed" });`,
  );
  stub(
    "agy",
    `if (args[0] === "login") process.exit(${exit});
fs.writeFileSync("agy.txt", "1");
say({ event: "init" });
for (let i = 0; i < 9; i++) say({ event: "step_update", text: "x".repeat(1e6) });
say({ event: "result", result: ${JSON.stringify(agy)} });`,
  );
  const messages = [];
  return {
    git,
    messages,
    calls: () =>
      fs.existsSync(log)
        ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse)
        : [],
    run: (workers = ["claude", "antigravity"], binary) =>
      orchestrate({
        cwd,
        task: "test",
        workers,
        signal: new AbortController().signal,
        team: new Team(() => {}),
        ids: [1, 2, 3],
        emit: (k, m) => messages.push([k, m]),
        binary:
          binary ||
          ((n) => (n === "node" ? process.execPath : path.join(dir, n))),
        baseDir: path.join(dir, "trees"),
      }),
  };
}
test("Claude and Antigravity finish a task without Codex", async (t) => {
  const f = fixture(t, {});
  assert.equal(await f.run(), "pass");
  const calls = f.calls();
  assert.ok(!calls.some((c) => c.name === "codex"));
  const [login, plan] = calls,
    review = calls.at(-1),
    agy = calls.find((c) => c.name === "agy" && c.args[0] !== "login");
  assert.deepEqual(login.args, ["login", "--status"]);
  for (const c of [plan, review]) {
    assert.equal(c.name, "claude");
    assert.equal(c.args[c.args.indexOf("--tools") + 1], "Read,Glob,Grep");
    assert.equal(c.seen, "initial\n", "the lead reads the commit");
  }
  assert.match(review.input, /PATCH 1[^]*claude\.txt[^]*PATCH 2[^]*agy\.txt/);
  assert.ok(agy.args.includes("--no-server"));
  const { permissions } = JSON.parse(
    agy.args[agy.args.indexOf("--settings") + 1],
  );
  assert.ok(permissions.deny.includes("command(*)"));
  assert.match(JSON.parse(agy.input).message.content, /Your assignment: two/);
  // The message bridge must not leak into the branch.
  const branch = f
    .git("branch", "--list", "radar/antigravity-*")
    .replace(/^\W+/, "");
  assert.equal(f.git("diff", "--name-only", "main", branch), "agy.txt");
  assert.ok(f.messages.some(([k, m]) => k === "review" && m === "reviewed"));
});
test("all three agents share one task", async (t) => {
  const f = fixture(t, {});
  assert.equal(await f.run(["codex", "claude", "antigravity"]), "pass");
  const work = f.calls().filter((c) => c.input.includes("Your assignment"));
  assert.deepEqual(work.map((c) => c.name).sort(), ["agy", "claude", "codex"]);
  for (const c of work) assert.equal(c.input.match(/Partner #/g).length, 2);
  assert.match(
    work.find((c) => c.name === "claude").input,
    /Partner #1: zero\nPartner #3: two/,
  );
  const refs = f.git("branch", "--list", "radar/*", "--format=%(objectname)");
  const review = f.calls().at(-1);
  assert.equal(review.name, "codex");
  for (const ref of refs.split("\n")) assert.ok(review.input.includes(ref));
  assert.ok(f.messages.some(([k, m]) => k === "gate" && /^PASS/.test(m)));
});
test("a signed-out Antigravity stops the task before quota is used", async (t) => {
  const f = fixture(t, { exit: 1 });
  await assert.rejects(f.run(), /agy login/);
  assert.deepEqual(
    f.calls().map((c) => c.args[0]),
    ["login"],
  );
  assert.equal(f.git("branch", "--list", "radar/*"), "");
});
test("Antigravity reporting success after a refusal is a failure", async (t) => {
  const f = fixture(t, {
    agy: {
      status: "SUCCESS",
      response: "",
      denied_actions: [{ action: "write_file", display_name: "Edit" }],
    },
  });
  await assert.rejects(f.run(), /write_file/);
  const g = fixture(t, { agy: { status: "ERROR", error: "quota used up" } });
  await assert.rejects(g.run(), /quota used up/);
});
test("a task needs at least two different, installed agents", async (t) => {
  const f = fixture(t, {});
  for (const team of [
    ["claude", "claude"],
    ["claude"],
    ["claude", "gemini"],
    ["claude", "constructor"],
    ["codex", "claude", "antigravity", "codex"],
    "claude,antigravity",
  ])
    await assert.rejects(f.run(team), /En az iki farklı ajan/);
  await assert.rejects(
    f.run(undefined, (n) => (n === "agy" ? undefined : process.execPath)),
    /Kurulu değil: Antigravity CLI \(agy\)$/,
  );
  assert.deepEqual(f.calls(), []);
});
test("Antigravity limits keep the user's own refusals", (t) => {
  const home = temp(t),
    dir = path.join(home, ".gemini", "antigravity-cli"),
    file = path.join(dir, "settings.json");
  assert.deepEqual(refusals(home), []);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({
      permissions: {
        allow: ["write_file(*)"],
        deny: ["read_file(/private)"],
        ask: ["mcp(*)"],
      },
    }),
  );
  const { permissions } = limits(home, dir, refusals(home));
  assert.deepEqual(permissions.allow, ["mcp(radar_team/*)"]);
  assert.deepEqual(permissions.ask, []);
  for (const rule of [
    "command(*)",
    "read_file(/private)",
    "mcp(*)",
    `write_file(${dir})`,
    `write_file(${path.join(home, ".agents")})`,
  ])
    assert.ok(permissions.deny.includes(rule), rule);
  fs.writeFileSync(file, "{ broken");
  assert.throws(() => refusals(home), /settings\.json/);
});
