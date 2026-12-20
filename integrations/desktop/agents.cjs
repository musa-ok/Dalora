const { tr } = require("./locale.cjs");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
// A lead also plans and reviews, so it needs a mode that cannot change files.
const agents = {
  codex: { title: "Codex", file: "codex", lead: true },
  claude: { title: "Claude Code", file: "claude", lead: true },
  antigravity: { title: "Antigravity", file: "agy" },
};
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
module.exports = { agents, limits, refusals };
