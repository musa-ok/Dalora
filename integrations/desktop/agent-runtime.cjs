const { tr } = require("./locale.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { options } = require("./team.cjs");
const { agents, kind, cliFailure, limits, refusals } = require("./agents.cjs");
const { run } = require("./runner.cjs");
const isResult = (line) => {
  try {
    return JSON.parse(line).event === "result";
  } catch {
    return false;
  }
};

function createAgentRuntime({
  files,
  signal,
  tmp,
  base,
  cwd,
  workers,
  pass,
  emit,
}) {
  const { node } = files;
  const runCLI = (...args) =>
    run(...args).catch((e) => {
      throw cliFailure(e);
    });
  // Claude Code also reports a failure as JSON, but exits with 1.
  async function claude(args, dir, prompt) {
    let answer;
    try {
      answer = JSON.parse(
        await runCLI(
          files.claude,
          [
            ...args,
            "-p",
            "--no-session-persistence",
            "--output-format",
            "json",
          ],
          dir,
          prompt,
          signal,
        ),
      );
    } catch (e) {
      try {
        answer = JSON.parse(e.out);
      } catch {
        throw e;
      }
      if (!answer.is_error) throw e;
    }
    if (answer.is_error)
      throw cliFailure(
        Error(answer.result?.replace(/\s+/g, " ") || tr("Claude başarısız")),
      );
    return answer;
  }
  // As a lead, Claude gets no shell. It reads a clean copy of the commit
  // instead of a checkout that may hold uncommitted edits.
  let view;
  async function copy() {
    if (view) return view;
    const dir = path.join(tmp, "base");
    const index = ["GIT_INDEX_FILE=" + path.join(tmp, "index"), "git"];
    for (const args of [
      ["read-tree", base],
      ["checkout-index", "--all", "--prefix=" + dir + path.sep],
    ])
      await run("env", [...index, ...args], cwd, "", signal);
    await fs.mkdir(dir, { recursive: true });
    return (view = dir);
  }
  let lead = workers.find((w) => agents[kind(w)].lead);
  // Read-only question to the lead, optionally answered in a JSON shape. The
  // prompt is built for the agent that answers, since each reads code its own way.
  async function ask(phase, doing, prompt, shape) {
    const done = await pass(
      phase,
      lead,
      async (name) => {
        emit(phase, agents[kind(name)].title + doing);
        const text = await prompt(kind(name));
        if (kind(name) === "codex") {
          const format = path.join(tmp, "plan.json");
          if (shape) await fs.writeFile(format, JSON.stringify(shape));
          return runCLI(
            files.codex,
            [
              "exec",
              "--ephemeral",
              "-s",
              "read-only",
              ...(shape ? ["--output-schema", format] : []),
              "-",
            ],
            cwd,
            text,
            signal,
          );
        }
        const answer = await claude(
          [
            "--strict-mcp-config",
            "--tools",
            "Read,Glob,Grep",
            ...(shape ? ["--json-schema", JSON.stringify(shape)] : []),
          ],
          await copy(),
          text,
        );
        return shape
          ? JSON.stringify(answer.structured_output ?? {})
          : String(answer.result || "");
      },
      true,
    );
    lead = done.name;
    return done.answer;
  }
  // One unattended turn that edits files in dir. Returns the closing message.
  async function act(name, dir, socket, prompt) {
    const opts = options(name, node, socket);
    if (name === "codex")
      return runCLI(
        files.codex,
        [...opts, "exec", "--ephemeral", "-s", "workspace-write", "-"],
        dir,
        prompt,
        signal,
      );
    if (name === "claude")
      return (
        await claude(
          [
            ...opts,
            "--permission-mode",
            "acceptEdits",
            "--tools",
            "Read,Write,Edit,Glob,Grep,mcp__radar_team__team_list,mcp__radar_team__team_send,mcp__radar_team__team_inbox",
          ],
          dir,
          prompt,
        )
      ).result;
    let failed;
    const output = await runCLI(
      files.antigravity,
      [
        ...opts,
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--mode",
        "accept-edits",
        "--disable-slash-commands",
        "--settings",
        JSON.stringify(limits(dir, path.dirname(socket), refusals())),
      ],
      dir,
      JSON.stringify({
        event: "user",
        message: {
          content:
            "Shell commands and web pages are blocked in this run. Do not try them. The orchestrator runs the tests.\n" +
            prompt,
        },
      }) + "\n",
      signal,
      [0],
      isResult,
    ).catch((e) => {
      failed = e;
      return e.out;
    });
    const result = output
      ? JSON.parse(output.split("\n").pop()).result
      : { status: "EMPTY" };
    const refused = (result.denied_actions || []).map((d) => d.action);
    if (refused.length)
      throw Error(
        tr("Antigravity izin verilmeyen bir işlemde durdu: ") +
          refused.join(", "),
      );
    if (result.status !== "SUCCESS")
      throw result.error
        ? cliFailure(Error(result.error.replace(/\s+/g, " ")))
        : failed || Error("Antigravity: " + result.status);
    if (failed) throw failed;
    return result.response;
  }
  return { ask, act };
}
module.exports = { createAgentRuntime };
