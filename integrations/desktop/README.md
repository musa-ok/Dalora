# Dalora · Desktop preview

<img src="mark.svg" alt="Dalora" width="84">

Dalora coordinates Codex, Claude Code and Antigravity in separate Git
worktrees. Choose two or three agents. You can pick the same provider twice.
Dalora uses
[Radar](https://github.com/Jake-Network/radar) to check the proposed combination
before you merge. Switch between English and Turkish in the top bar. The choice
persists across restarts. The desktop preview targets Apple Silicon Macs.

## Install the preview

Verify the DMG with `shasum -a 256 -c SHA256SUMS` in the download folder.
Mount the image and drag Dalora into Applications. This build is signed
ad hoc. It is not Apple-notarized, so Gatekeeper may block it. Use the source
build below if needed. Git, Node.js (24 recommended) and either the Codex CLI
or Claude Code must be installed and signed in separately. The other agents
are optional. Check them with `codex login status`, `claude auth status` or
`agy login --status` before running a task.

### Antigravity

Dalora drives Antigravity through its command-line tool, `agy`. Install it
with Google's installer, sign in, then start it once on its own:

```sh
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy login
agy
```

The first start shows Google's terms. It also asks whether Google may collect
your interactions. That box is ticked by default in agy 1.6.1.

## Quick start

1. Choose a trusted project with a committed main branch.
2. Enter a task in **Overview**. Select a source branch and your agents.
   Click the team name to adjust counts with **+** and **−**. The panel shows
   who will plan and review. Dalora remembers the last valid team. Initially
   it offers Codex and Claude Code, or two instances of the available lead.
3. Under **Settings**, opt in to tests and select whether to retry failures.
   You can also enable handover for this task if you chose two providers.
4. Click **Start task**. This uses your provider quotas.
5. Read the final review and inspect each branch under **Project status**.
   The branch comparison omits uncommitted files by default.

## Storage and cleanup

**Task history** shows the last 50 tasks, paths, and bounded reports.
These are stored unencrypted in the local Electron userData directory
as jobs.json with owner-only permissions. Do not paste secrets. Clear
records with **Clear history**. A stopped run may appear as interrupted
at restart. Sessions do not resume automatically. The CLI tools may retain
separate data and send project context to their providers.

Under **Project status**, use **Remove worktree** to remove a clean managed
worktree. Close active agents first. The confirmation shows the path.
The branch and its commits remain. Modified, ignored or untracked files
block cleanup. Never manually remove the main checkout.

## Build from source

Open `Dalora.command` on macOS with Go, a C compiler and Node/npm.
For development, build the engine from the Radar root with
`go build -o bin/radar ./cmd/radar`, then run `npm ci && npm start` here.

Choose a trusted Git checkout from the top bar. Start Codex, Claude Code or
Antigravity in a listed worktree. Each button needs its own CLI. Each
interactive terminal uses your local CLI's permissions and authentication.
By default each launch creates a radar/<agent>-<id> branch in
~/.radar-desk/worktrees based on the selected checkout's HEAD. Uncommitted
edits and dependencies are not copied. Uncheck isolation to use the existing
checkout. Worktrees and branches survive exit. Inspect git worktree list
before removing any finished worktree. Worktrees share Git metadata and are
not security sandboxes.

Start a second agent in the same repo to split the view. Use the terminal
selector to switch partners or return to one pane. Click a pane to focus
it before interrupting or stopping it.

Each CLI gets a session-only MCP server called radar_team. Ask the agents
to use team_list, team_send(to, text) and team_inbox(after). Tools may
require CLI approval. The local broker limits delivery to active sessions
with the same Git common directory. Each inbox holds the latest 100 messages
in memory and disappears on exit. Delivery is not a read receipt. Messages
never enter a terminal as keystrokes. Do not include secrets in messages.
The Messages panel shows recent traffic for the focused repository.
Antigravity reads this server from the session's own temporary folder, which
Dalora adds to its workspace. Nothing is written to your checkout.
Run node --test team.test.cjs to check the MCP bridge and worktree isolation.

Switching the monitored repository leaves existing sessions in place.
Use Interrupt to send Ctrl+C, Stop to end a session. Closing the app ends
its sessions. Terminal history is kept in memory by the UI. CLIs can
maintain their own history.

Local overlap counts compare saved paths. They do not establish conflicts.
The static gate checks committed changes by default. Dirty preview may
reject text normalization. Disable it to resume committed checks.

For smoke tests set RADAR_DESK_ROOT to a trusted disposable Git fixture
with main plus checked-out branches one and two with conflicting commits.
Run npm start -- --smoke for the dashboard or npm start -- --session-smoke
to start the real Codex and Claude Code CLIs, wait for terminal output,
switch and stop them.
The latter sends no task prompts.

## Agent Orchestrator

Select a source checkout, pick two or three agents and describe one task. A
team can hold the same agent more than once, for example two Claude Code. The
run pins the source HEAD, asks the lead agent for a structured plan with one
part per agent, then runs the agents concurrently in fresh worktrees. The lead
decides the split, but follows the task if it says who does what.
Codex leads if you picked it. Otherwise Claude Code leads, so a task can run
without Codex. Every choice includes one of those two, so Antigravity never
has to lead.

The workers have separate local MCP inboxes. Claude uses acceptEdits with
file tools. Codex uses workspace-write. Antigravity uses accept-edits. All
of them use your CLI configuration and may consume quota. Only use trusted
repositories. Worktrees do not isolate host access.

Antigravity stops halfway if it needs an approval that nobody can give, so
Dalora refuses shell commands and web pages for it from the start. It cannot
run the tests itself. Rules you set to deny or ask in
~/.gemini/antigravity-cli/settings.json also count as refusals during a task.
An unattended agy starts the MCP servers that a repository defines in
.agents/mcp_config.json without asking. Check that file before you run a task
in someone else's project.

Each worker's nonignored edits are staged and committed locally after
git diff --cached --check. Nothing is pushed or merged automatically.
Inspect every commit before sharing. The original checkout is not used
for worker edits. Canceled or failed tasks may leave partial worktrees.
A worker returning no changes blocks the combined check.

Radar checks all commit IDs together against the pinned base. With the
test box checked, Radar also requests selected tests under your local
account. Without it only static checks run. A passing gate is not proof
that the task is complete. The last stage asks the lead to read every diff
and report gaps. Check its review separately from the gate verdict. A Claude
lead has no shell here. It reads an exported copy of the base commit and gets
each diff in its prompt, cut and marked after 200,000 characters.

Run node --test *.test.cjs with a built Radar binary. Orchestration tests
use fake CLI responses and real Git repositories and Radar.

### Handover at a usage limit

Handover is **off by default**. Enable it under **Settings** for one task.
Changing the team or finishing the task clears consent. A quota error can
transfer planning, implementation, repair or review to a different signed-in
provider you selected. Only Codex and Claude Code can plan or review.
Repeated slots share their provider’s quota.

The next worker can read your code and any unfinished edits in the same
worktree. Dalora checks the branch and commit before resuming. If the
checkout moved or nobody eligible is available, the step stops. Review
partial changes in **Project status**.

Dalora recognizes a limit by the last line of the CLI's error. Any other error
stops the task. Antigravity retries on its own for about two minutes before it
reports a limit. It never plans or reviews, so the review is missing when
Codex and Claude Code are both out of quota. The task then stops and shows the
Radar result. Interactive terminals are not handed over.

## Automatic test repair

Enable combined tests to enable automatic repair (checked by default).
Uncheck repair to run tests only once. Each gate can request up to eight
additional diagnostic subset runs. At most two repair rounds are allowed,
with one call per implicated agent per round. This may consume extra quota.
The agent that did the part starts a fresh task in its worktree, receiving the
assignment, shared contract, failed command, case names and reported locations.

Only observed test failures with a passing base and an isolated single
branch are routed. Attribution is a lead, not proof of causation. Failures
seen only in combination, unavailable tests, and infrastructure errors
require manual review. The repair must leave HEAD unchanged and starts
from a clean worktree. Common test and configuration paths are rejected
by a filename heuristic. Inspect repairs before merging. Rejected edits
remain available for inspection.

After a repair, Radar checks the new combined commits. If a previously
failed command is missing or fewer non-skipped tests ran, a nominal pass
is treated as blocked. Command and count checks cannot establish individual
case identity. No automatic merge or push is performed.


## Release checks

Run `npm test` and `node --test ../handoff/test.mjs` from this directory.
For a live, quota-consuming check, run `node live-test.cjs`. It creates
a temporary arithmetic repo and sends only the sample task to Codex and
Claude Code. To include Antigravity, run
`node live-test.cjs codex,claude,antigravity`. For two instances of Claude Code,
use `node live-test.cjs claude,claude-2`. Live checks leave handover off.

Run `npm run dmg` on Apple Silicon to build the image in dist.
The Dalora workflow verifies changes and uploads a preview. Pushing a
dalora-v* tag creates a draft GitHub release. The Apple Silicon preview uses an ad-hoc signature and has no Apple notarization.

## Troubleshooting

- If an agent is missing, check its CLI path and login from Terminal.
- If no checks run, inspect the selected test runner and dependencies.
  BLOCKED means verification is incomplete.
- Fresh worktrees omit ignored dependencies. Install them separately as needed.
- If worktree creation fails, ensure the selected repository has a commit
  and your account can write to the Git common directory.

MIT license. The embedded Radar engine retains its original license.
