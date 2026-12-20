# Dalora · Desktop preview

<img src="mark.svg" alt="Dalora" width="84">

Dalora coordinates Codex and Claude Code in separate Git worktrees. It uses
[Radar](https://github.com/Jake-Network/radar) to check the proposed combination
before you merge. The interface is in Turkish. The desktop preview targets
Apple Silicon Macs.

## Install the preview

Verify the DMG with `shasum -a 256 -c SHA256SUMS` in the download folder.
Mount the image and drag Dalora into Applications. This build is signed
ad hoc. It is not Apple-notarized, so Gatekeeper may block it. Use the source
build below if needed. Git, Node.js (24 recommended), and the respective
authenticated Codex and Claude Code CLIs must be installed separately.
Both agents are required for orchestration. Check `codex login status`
and `claude auth status` before running a task.

## Quick start

1. Choose a trusted project with a committed main branch.
2. Enter a task in **Genel bakış**. Select a source branch.
3. Under **Ayarlar**, opt in to tests and select whether to retry failures.
4. Click **Görevi başlat**. This uses your provider quotas.
5. Read the final review and inspect both branches under **Proje durumu**.
   The branch comparison omits uncommitted files by default.

## Storage and cleanup

**Görev geçmişi** shows the last 50 tasks, paths, and bounded reports.
These are stored unencrypted in the local Electron userData directory
as jobs.json with owner-only permissions. Do not paste secrets. Clear
records with **Geçmişi temizle**. A stopped run may appear as interrupted
at restart. Sessions do not resume automatically. The CLI tools may retain
separate data and send project context to their providers.

Under **Proje durumu**, use **Dizini kaldır** to remove a clean managed
worktree. Close active agents first. The confirmation shows the path.
The branch and its commits remain. Modified, ignored or untracked files
block cleanup. Never manually remove the main checkout.

## Build from source

Open `Dalora.command` on macOS with Go, a C compiler and Node/npm.
For development, build the engine from the Radar root with
`go build -o bin/radar ./cmd/radar`, then run `npm ci && npm start` here.

Choose a trusted Git checkout from the top bar. Start Codex or Claude Code
in a listed worktree. Both CLIs must be installed separately for their
respective buttons. Each interactive terminal uses your local CLI's
permissions and authentication. By default each launch creates a radar/<agent>-<id> branch in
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
Run node --test team.test.cjs to check the MCP bridge and worktree isolation.

Switching the monitored repository leaves existing sessions in place.
Use Kes to send Ctrl+C, Durdur to end a session. Closing the app ends
its sessions. Terminal history is kept in memory by the UI. CLIs can
maintain their own history.

Local overlap counts compare saved paths. They do not establish conflicts.
The static gate checks committed changes by default. Dirty preview may
reject text normalization. Disable it to resume committed checks.

For smoke tests set RADAR_DESK_ROOT to a trusted disposable Git fixture
with main plus checked-out branches one and two with conflicting commits.
Run npm start -- --smoke for the dashboard or npm start -- --session-smoke
to start both real CLIs, wait for terminal output, switch and stop them.
The latter sends no task prompts.

## Agent Orchestrator

Select a source checkout and describe one task. The run pins the source
HEAD, asks Codex for a structured two-part plan, then runs Codex and
Claude Code concurrently in fresh worktrees. The workers have separate
local MCP inboxes. Claude uses acceptEdits with file tools. Codex uses
workspace-write. Both use your CLI configuration and may consume quota.
Only use trusted repositories. Worktrees do not isolate host access.

Each worker's nonignored edits are staged and committed locally after
git diff --cached --check. Nothing is pushed or merged automatically.
Inspect both commits before sharing. The original checkout is not used
for worker edits. Canceled or failed tasks may leave partial worktrees.
A worker returning no changes blocks the combined check.

Radar checks both commit IDs together against the pinned base. With the
test box checked, Radar also requests selected tests under your local
account. Without it only static checks run. A passing gate is not proof
that the task is complete. The last stage asks Codex to read both diffs
and report gaps. Check its review separately from the gate verdict.

Run node --test *.test.cjs with a built Radar binary. Orchestration tests
use fake CLI responses and real Git repositories and Radar.

## Automatic test repair

Enable combined tests to enable automatic repair (checked by default).
Uncheck repair to run tests only once. Each gate can request up to eight
additional diagnostic subset runs. At most two repair rounds are allowed,
with one call per implicated agent per round. This may consume extra quota.
The same CLI starts a fresh task in its existing worktree, receiving the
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
a temporary arithmetic repo and sends only the sample task to the two CLIs.
Run `npm run dmg` on Apple Silicon to build the image in dist.
The Dalora workflow verifies changes and uploads a preview. Pushing a
dalora-v* tag creates a draft GitHub release. A maintainer must inspect,
sign and notarize the public build.

## Troubleshooting

- If an agent is missing, check its CLI path and login from Terminal.
- If no checks run, inspect the selected test runner and dependencies.
  BLOCKED means verification is incomplete.
- Fresh worktrees omit ignored dependencies. Install them separately as needed.
- If worktree creation fails, ensure the selected repository has a commit
  and your account can write to the Git common directory.

MIT license. The embedded Radar engine retains its original license.
