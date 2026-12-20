const { tr } = require("./locale.cjs");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
// A lead also plans and reviews, so it needs a mode that cannot change files.
// status: the arguments that fail when the CLI is signed out.
const agents = {
  codex: {
    title: "Codex",
    file: "codex",
    status: ["login", "status"],
    lead: true,
  },
  claude: {
    title: "Claude Code",
    file: "claude",
    status: ["auth", "status"],
    lead: true,
  },
  antigravity: {
    title: "Antigravity",
    file: "agy",
    status: ["login", "--status"],
  },
};
// A team can hold the same agent more than once: claude-2 is the second Claude.
const kind = (name) => name.replace(/-\d$/, "");
// The closing line of an error, if it says that the account has no quota left.
// Codex prints the whole conversation first, so the rest is not evidence.
function spent(message) {
  const line = message.trim().split("\n").at(-1);
  return /(hit|reached|exhausted) your\b.{0,40}\b(limit|quota|capacity)|\b(usage|session|hour|weekly|monthly|quota) limit reached|quota (reached|exceeded)|out of (usage credits|quota)|RESOURCE_EXHAUSTED|\b(http|status|error|rejected)\W{0,3}429\b/i.test(
    line,
  )
    ? line
    : "";
}
// Only classify failures from a CLI, never errors from Git, files or the team bridge.
function cliFailure(error) {
  const reason = spent(error.message);
  if (reason) error.quotaReason = reason;
  return error;
}
// What the user told agy to refuse or to ask about first.
function refusals(home = os.homedir()) {
  const file = path.join(home, ".gemini", "antigravity-cli", "settings.json");
  if (!fs.existsSync(file)) return [];
  try {
    const { permissions } = JSON.parse(fs.readFileSync(file, "utf8"));
    return [...(permissions?.deny || []), ...(permissions?.ask || [])];
  } catch {
    throw Error(tr("Antigravity ayarları okunamadı: ") + file);
  }
}
// agy asks before risky actions. In an unattended run nobody can answer: it then
// stops halfway and still reports success. Refusing up front lets it carry on.
// These lists replace the user's lists for one run, so their refusals are added.
function limits(checkout, bridge, own = []) {
  // agy runs the MCP servers and hooks it finds in these folders at its next start.
  const config = [".agents", ".agent", "_agents", "_agent"]
    .concat(".gemini", ".gemini-plugin")
    .map((dir) => path.join(fs.realpathSync(checkout), dir));
  return {
    toolPermission: "request-review",
    allowNonWorkspaceAccess: false,
    permissions: {
      allow: ["mcp(radar_team/*)"],
      ask: [],
      deny: [
        "command(*)",
        "unsandboxed(*)",
        "read_url(*)",
        "execute_url(*)",
        ...[fs.realpathSync(bridge), ...config].map((p) => `write_file(${p})`),
        ...own,
      ],
    },
  };
}
module.exports = { agents, kind, spent, cliFailure, limits, refusals };
