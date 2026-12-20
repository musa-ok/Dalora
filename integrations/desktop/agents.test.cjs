const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { limits, refusals, spent } = require("./agents.cjs");
const { orchestrate } = require("./orchestrator.cjs");
const { Team } = require("./team.cjs");
function temp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agy-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
// A repository with an uncommitted edit, plus stand-ins for the three CLIs.
// Each one works on a file named after its part of the plan. The agy replies and
// the quota errors copy what the real CLIs print.
// tired: agents out of quota, for "all" calls or only while they "work".
function fixture(
  t,
  {
    agy = { status: "SUCCESS", response: "done" },
    tired = {},
    signedOut = [],
  } = {},
) {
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
  const stub = (name, body, empty) =>
    fs.writeFileSync(
      path.join(dir, name),
      `#!${process.execPath}
const fs = require("fs"), args = process.argv.slice(2);
const say = (o) => fs.writeSync(1, JSON.stringify(o) + "\\n");
const input = fs.readFileSync(0, "utf8");
const seen = fs.existsSync("base") && fs.readFileSync("base", "utf8");
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ name: "${name}", args, input, seen, cwd: process.cwd() }) + "\\n");
if (args.join().includes("status")) process.exit(${signedOut.includes(name) ? 1 : 0});
const part = /Your assignment: part of ([a-z0-9-]+)/.exec(input)?.[1];
const parts = (schema) => Object.fromEntries(schema.required.map((k) => [k, "part of " + k]));
const tired = "${tired[name] || ""}";
if (tired === "all" || (tired && part)) {
  if (part) fs.writeFileSync("unfinished-" + part, "${name}");
  if (tired === "moved") require("child_process").execFileSync("git", ["switch", "--detach"]);
  ${empty}
}
if (part) fs.writeFileSync(part + ".txt", "${name}");
${body}`,
      { mode: 0o755 },
    );
  stub(
    "codex",
    `const schema = args[args.indexOf("--output-schema") + 1];
if (args.includes("--output-schema")) say(parts(JSON.parse(fs.readFileSync(schema, "utf8"))));
else fs.writeSync(1, part ? "done" : "reviewed by codex");`,
    `fs.writeSync(2, "user\\n" + input + "\\n\\nERROR: " + (tired === "broken" ? "stream disconnected before completion" : "You’ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at 3:24 PM.") + "\\n");
  process.exit(1);`,
  );
  stub(
    "claude",
    `const schema = args[args.indexOf("--json-schema") + 1];
if (args.includes("--json-schema")) say({ structured_output: parts(JSON.parse(schema)) });
else say({ result: part ? "done" : "reviewed" });`,
    `say({ is_error: true, api_error_status: 429, result: "You've hit your limit · resets 3pm (Europe/Istanbul)" });
  process.exit(1);`,
  );
  stub(
    "agy",
    `say({ event: "init" });
for (let i = 0; i < 9; i++) say({ event: "step_update", text: "x".repeat(1e6) });
say({ event: "result", result: ${JSON.stringify(agy)} });`,
    `say({ event: "result", result: { status: "ERROR", error: "agent executor error: generating and executing: Error 429, Message: You exceeded your current quota, please check your plan and billing details., Status: RESOURCE_EXHAUSTED, Details: []" } });
  process.exit(3);`,
  );
  const messages = [];
  return {
    git,
    messages,
    calls: () =>
      fs.existsSync(log)
        ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse)
        : [],
    run: (workers = ["claude", "antigravity"], more) =>
      orchestrate({
        cwd,
        task: "test",
        workers,
        signal: new AbortController().signal,
        team: new Team(() => {}),
        ids: [1, 2, 3],
        emit: (...args) => messages.push(args),
        binary: (n) => (n === "node" ? process.execPath : path.join(dir, n)),
        baseDir: path.join(dir, "trees"),
        ...more,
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
  assert.match(
    review.input,
    /PATCH 1[^]*claude\.txt[^]*PATCH 2[^]*antigravity\.txt/,
  );
  assert.ok(agy.args.includes("--no-server"));
  const { permissions } = JSON.parse(
    agy.args[agy.args.indexOf("--settings") + 1],
  );
  assert.ok(permissions.deny.includes("command(*)"));
  assert.match(
    JSON.parse(agy.input).message.content,
    /Your assignment: part of antigravity/,
  );
  // The message bridge must not leak into the branch.
  const branch = f
    .git("branch", "--list", "radar/antigravity-*")
    .replace(/^\W+/, "");
  assert.equal(f.git("diff", "--name-only", "main", branch), "antigravity.txt");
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
    /Partner #1 \(codex\): part of codex\nPartner #3 \(antigravity\): part of antigravity/,
  );
  const refs = f.git("branch", "--list", "radar/*", "--format=%(objectname)");
  const review = f.calls().at(-1);
  assert.equal(review.name, "codex");
  for (const ref of refs.split("\n")) assert.ok(review.input.includes(ref));
  assert.ok(f.messages.some(([k, m]) => k === "gate" && /^PASS/.test(m)));
});
test("a signed-out Antigravity stops the task before quota is used", async (t) => {
  const f = fixture(t, { signedOut: ["agy"] });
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
test("the same agent can take several parts", async (t) => {
  const f = fixture(t);
  assert.equal(await f.run(["claude", "claude-2"]), "pass");
  assert.ok(f.calls().every((c) => c.name === "claude"));
  const branches = f
    .git("branch", "--list", "radar/*", "--format=%(refname:short)")
    .split("\n");
  assert.equal(branches.length, 2);
  const files = branches.map((b) => {
    assert.match(b, /^radar\/claude-[a-f0-9]{8}-[a-f0-9]$/);
    return f.git("diff", "--name-only", "main", b);
  });
  assert.deepEqual(files.sort(), ["claude-2.txt", "claude.txt"]);
  assert.ok(f.messages.some(([k, m]) => k === "claude-2" && m === "done"));
});
const doing = (f) => f.calls().filter((c) => /Your assignment/.test(c.input));
test("an agent out of quota hands its unfinished part over", async (t) => {
  const f = fixture(t, { tired: { codex: "work" } });
  assert.equal(await f.run(["codex", "claude"], { relay: true }), "pass");
  const [first, then] = doing(f).filter((c) =>
    c.input.includes("Your assignment: part of codex"),
  );
  assert.deepEqual([first.name, then.name], ["codex", "claude"]);
  assert.equal(then.cwd, first.cwd, "the work continues in the same checkout");
  assert.doesNotMatch(first.input, /ran out of quota/);
  assert.match(then.input, /ran out of quota[^]*unfinished edits/);
  // The plan still calls this part codex, and Claude has a part of its own.
  assert.match(then.input, /call you "codex"[^]*Partner #2 \(claude\)/);
  const branch = f.git("branch", "--list", "radar/codex-*").replace(/^\W+/, "");
  assert.equal(
    f.git("diff", "--name-only", "main", branch),
    "codex.txt\nunfinished-codex",
  );
  const [, text, next] = f.messages.find((m) => m[2]);
  assert.equal(next, "Claude Code");
  assert.match(text, /Codex[^]*Claude Code\nERROR: You’ve hit .*3:24 PM\.$/);
  // Codex planned, then ran dry. It is not asked to review.
  assert.equal(f.calls().at(-1).name, "claude");
  assert.ok(f.messages.some(([k, m]) => k === "review" && m === "reviewed"));
});
test("a changed checkout stops handover before another worker edits it", async (t) => {
  const f = fixture(t, { tired: { codex: "moved" } });
  await assert.rejects(
    f.run(["codex", "claude"], { relay: true }),
    /Branch veya HEAD değişti/,
  );
  assert.equal(
    doing(f).filter((c) => c.input.includes("Your assignment: part of codex"))
      .length,
    1,
  );
});
test("a local error mentioning quota cannot trigger a transfer", async (t) => {
  const f = fixture(t, {});
  const team = new Team(() => {});
  team.join = async () => {
    throw Error("quota exceeded");
  };
  await assert.rejects(
    f.run(["codex", "claude"], { relay: true, team }),
    /quota exceeded/,
  );
  assert.deepEqual(
    f.calls().map((c) => c.name),
    ["codex"],
  );
});
test("a lead out of quota is replaced before the work starts", async (t) => {
  const f = fixture(t, { tired: { codex: "all" } });
  assert.equal(await f.run(["codex", "claude"], { relay: true }), "pass");
  const names = f.calls().map((c) => c.name);
  assert.equal(names.filter((n) => n === "codex").length, 1);
  assert.deepEqual(
    doing(f).map((c) => c.name),
    ["claude", "claude"],
  );
  assert.match(f.calls().at(-1).input, /PATCH 2/);
  assert.equal(f.calls().at(-1).name, "claude");
  assert.equal(f.git("branch", "--list", "radar/codex-*"), "");
});
test("handover never contacts an unselected provider", async (t) => {
  for (const workers of [
    ["codex", "antigravity"],
    ["codex", "codex-2"],
  ]) {
    const f = fixture(t, { tired: { codex: "all" } });
    await assert.rejects(
      f.run(workers, { relay: true }),
      /Devralacak ajan kalmadı/,
    );
    assert.ok(
      f.calls().every((c) => c.name === "codex" || c.args[0] === "login"),
    );
    assert.equal(
      f.calls().some((c) => c.name === "claude"),
      false,
    );
    assert.equal(doing(f).length, 0);
  }
});
test("a signed-out agent is not asked to take over", async (t) => {
  const f = fixture(t, { tired: { codex: "all" }, signedOut: ["claude"] });
  await assert.rejects(
    f.run(["codex", "claude"], { relay: true }),
    /Claude Code: giriş yapılmamış/,
  );
  assert.deepEqual(
    f.calls().map((c) => c.name),
    ["codex", "claude"],
  );
  assert.equal(f.calls().at(-1).input, "");
});
test("handover needs explicit consent on each task", async (t) => {
  for (const relay of [undefined, false, "true"]) {
    const f = fixture(t, { tired: { codex: "all" } });
    await assert.rejects(
      f.run(["codex", "claude"], { relay }),
      /hit your usage limit/,
    );
    assert.deepEqual(
      f.calls().map((c) => c.name),
      ["codex"],
    );
  }
});
test("nothing is handed over when it should not be", async (t) => {
  const broken = fixture(t, { tired: { codex: "broken" } });
  await assert.rejects(
    broken.run(["codex", "claude"], {
      relay: true,
      task: "you've hit your usage limit",
    }),
    /stream disconnected/,
  );
  assert.equal(doing(broken).length, 2);
  const off = fixture(t, { tired: { codex: "work" } });
  await assert.rejects(
    off.run(["codex", "claude"], { relay: false }),
    /hit your usage limit/,
  );
  assert.equal(doing(off).length, 2);
  const all = fixture(t, {
    tired: { codex: "work", claude: "work", agy: "work" },
  });
  await assert.rejects(
    all.run(["codex", "claude", "antigravity"], { relay: true }),
    /Devralacak ajan kalmadı\./,
  );
});
test("quota errors of the three CLIs are told apart from other errors", () => {
  for (const message of [
    "user\nSay hi\n\nERROR: You’ve hit your usage limit. Try again at 3:24 PM.\n",
    "You've hit your limit · resets 3pm (Europe/Istanbul)",
    "You've hit your org's monthly usage limit",
    "API Error: Request rejected (429) · This request would exceed your account's rate limit.",
    "You've reached your quota limit. Resets in 2h.",
    "You have exhausted your quota on this model.",
    "You've hit your 5-hour limit · resets 3:20pm (Europe/Istanbul)",
    "Error 429, Message: quota, Status: RESOURCE_EXHAUSTED, Details: []",
    "ERROR: exceeded retry limit, last status: 429 Too Many Requests",
  ])
    assert.ok(spent(message), message);
  for (const message of [
    "",
    "user\nExplain “You've hit your usage limit”\n\nERROR: stream disconnected",
    "RangeError: recursion limit reached",
    "ERROR: calc.py:429: invalid syntax",
    "Not logged in",
  ])
    assert.equal(spent(message), "", message);
});
test("a task needs two or three agents, a lead and their CLIs", async (t) => {
  const f = fixture(t, {});
  for (const team of [
    ["claude", "claude"],
    ["claude"],
    ["claude", "gemini"],
    ["claude", "constructor"],
    ["codex", "claude", "antigravity", "claude-2"],
    ["antigravity", "antigravity-2"],
    "claude,antigravity",
  ])
    await assert.rejects(f.run(team), /İki veya üç ajan seç/);
  await assert.rejects(
    f.run(undefined, {
      binary: (n) => (n === "agy" ? undefined : process.execPath),
    }),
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
