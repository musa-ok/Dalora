const test = require("node:test");
const assert = require("node:assert/strict");
const { Team, options, prepare } = require("./team.cjs");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StdioClientTransport,
} = require("@modelcontextprotocol/sdk/client/stdio.js");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
test("MCP exchanges scoped messages between two independent clients", async (t) => {
  const notes = [],
    team = new Team((n) => notes.push(n));
  async function connect(id, repo, name = "claude") {
    const socket = await team.join({
      id,
      name: "test",
      branch: "b" + id,
      repo,
    });
    const client = new Client({ name: "test", version: "1" });
    t.after(async () => {
      await client.close();
      team.leave(id);
    });
    let servers = options(name, process.execPath, socket).at(-1);
    // agy gets a folder that holds the same configuration.
    if (name === "antigravity")
      servers = fs.readFileSync(
        path.join(servers, ".agents", "mcp_config.json"),
        "utf8",
      );
    await client.connect(
      new StdioClientTransport(JSON.parse(servers).mcpServers.radar_team),
    );
    return async (name, args = {}) => {
      const result = await client.callTool({
        name: "team_" + name,
        arguments: args,
      });
      return JSON.parse(result.content[0].text);
    };
  }
  const a = await connect(1, "repo"),
    b = await connect(2, "repo", "antigravity");
  await connect(3, "other");
  assert.deepEqual(
    (await a("list")).sessions.map((s) => s.id),
    [1, 2],
  );
  assert.ok((await a("send", { to: 3, text: "private" })).error);
  await a("send", { to: 2, text: "Merhaba 🛰" });
  assert.equal((await b("inbox"))[0].text, "Merhaba 🛰");
  assert.deepEqual(await b("inbox", { after: 1 }), []);
  await b("send", { to: 1, text: "OK" });
  assert.equal((await a("inbox"))[0].text, "OK");
  assert.equal(notes.length, 2);
});
test("isolated worktree starts clean and shares the original repository", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, "repo");
  fs.mkdirSync(root);
  const git = (...args) =>
    require("node:child_process").execFileSync("git", args, { cwd: root });
  git("init", "-q");
  fs.writeFileSync(path.join(root, "f"), "base");
  git("add", "f");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "commit",
    "-qm",
    "base",
  );
  fs.writeFileSync(path.join(root, "f"), "dirty");
  const a = await prepare(root, "codex", true, path.join(dir, "trees"));
  assert.equal(fs.readFileSync(path.join(a.cwd, "f"), "utf8"), "base");
  assert.equal(fs.readFileSync(path.join(root, "f"), "utf8"), "dirty");
  assert.equal((await prepare(a.cwd, "claude", false)).repo, a.repo);
});
