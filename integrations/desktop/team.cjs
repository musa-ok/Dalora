const { tr } = require("./locale.cjs");
const net = require("node:net"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { randomUUID } = require("node:crypto");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
async function prepare(
  cwd,
  name,
  isolate,
  base = path.join(os.homedir(), ".radar-desk", "worktrees"),
  pinned,
) {
  const git = async (...args) =>
    (await exec("git", ["-C", cwd, ...args], { timeout: 60000 })).stdout.trim();
  const repo = fs.realpathSync(
    await git("rev-parse", "--path-format=absolute", "--git-common-dir"),
  );
  if (!isolate)
    return {
      repo,
      cwd,
      branch: (await git("branch", "--show-current")) || "HEAD",
    };
  const slug = name + "-" + randomUUID().slice(0, 10);
  const branch = "radar/" + slug;
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const dest = path.join(base, slug);
  const commit = pinned || (await git("rev-parse", "--verify", "HEAD"));
  await git("worktree", "add", "-b", branch, dest, commit);
  return { repo, branch, cwd: dest };
}
class Team {
  members = new Map();
  constructor(notify) {
    this.notify = notify;
  }
  peers(id) {
    const self = this.members.get(id);
    return [...this.members.values()]
      .filter((m) => m.repo === self?.repo)
      .map(({ id, name, branch }) => ({ id, name, branch }));
  }
  call(id, { op, to, text, after = 0 }) {
    const self = this.members.get(id);
    if (!self) throw Error(tr("Oturum kapalı"));
    if (op === "list") return { you: id, sessions: this.peers(id) };
    if (op === "read") return self.inbox.filter((m) => m.seq > after);
    const peer = this.members.get(to);
    if (
      op !== "send" ||
      peer?.repo !== self.repo ||
      to === id ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 2000
    )
      throw Error(tr("Geçersiz alıcı veya mesaj"));
    const msg = { seq: ++peer.seq, from: id, to, text, time: Date.now() };
    peer.inbox.push(msg);
    if (peer.inbox.length > 100) peer.inbox.shift();
    this.notify(msg);
    return { delivered: to, seq: msg.seq };
  }
  async join(info) {
    const { id } = info;
    const dir = fs.mkdtempSync("/tmp/radar-desk-");
    const socket = path.join(dir, "team.sock");
    const server = net.createServer((c) => {
      c.setTimeout(5000, () => c.destroy());
      c.on("error", () => c.destroy());
      let raw = "";
      c.setEncoding("utf8");
      c.on("data", (part) => {
        raw += part;
        if (raw.length > 16000) return c.destroy();
        if (!raw.includes("\n")) return;
        c.removeAllListeners("data");
        try {
          c.end(JSON.stringify(this.call(id, JSON.parse(raw))));
        } catch (e) {
          c.end(JSON.stringify({ error: e.message }));
        }
      });
    });
    await new Promise((resolve, reject) =>
      server.once("error", reject).listen(socket, resolve),
    );
    this.members.set(id, { ...info, inbox: [], seq: 0, server, dir });
    return socket;
  }
  leave(id) {
    const m = this.members.get(id);
    if (!m) return;
    this.members.delete(id);
    m.server.close();
    fs.rmSync(m.dir, { recursive: true, force: true });
  }
}
function options(name, node, socket) {
  const args = [path.join(__dirname, "bridge.cjs"), socket];
  const servers = JSON.stringify({
    mcpServers: { radar_team: { command: node, args } },
  });
  if (name === "claude") return ["--mcp-config", servers];
  if (name === "antigravity") {
    // agy reads MCP servers only from workspace folders. The session's own temp
    // folder joins the workspace, so nothing is written to the checkout.
    const dir = path.dirname(socket);
    fs.mkdirSync(path.join(dir, ".agents"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".agents", "mcp_config.json"), servers);
    // Without --no-server the work outlives this process in a shared server.
    return ["--no-server", "--add-dir", dir];
  }
  return [
    "-c",
    "mcp_servers.radar_team.command=" + JSON.stringify(node),
    "-c",
    "mcp_servers.radar_team.args=" + JSON.stringify(args),
  ];
}
module.exports = { prepare, Team, options };
