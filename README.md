<p align="center"><img src="integrations/desktop/mark.svg" width="92" alt=""></p>

# Dalora

Run **Codex, Claude Code and Antigravity** on one task, each in its own Git worktree. Use all three or any two. Test their combined changes before you merge.

[Watch the 28-second demo in English](https://github.com/musa-ok/Dalora/releases/download/preview-0.9.1/Dalora-EN.mp4) · [Türkçe tanıtım](https://github.com/musa-ok/Dalora/releases/download/preview-0.9.1/Dalora-TR.mp4) · [Download the macOS preview](https://github.com/musa-ok/Dalora/releases/tag/preview-0.9.1)

![Dalora desktop in English with a shopping cart task ready to start for all three agents](docs/dalora.png)

## Run from source

The preview targets Apple Silicon Macs. Switch between English and Turkish in the top bar. Install Git, Xcode Command Line Tools, Go 1.23+ and Node.js 24 with npm. Install and sign in to the CLIs of at least two agents. Antigravity's is called `agy`; the [desktop guide](integrations/desktop/README.md#antigravity) covers its setup. The app does not include AI subscriptions.

```sh
git clone https://github.com/musa-ok/Dalora.git
cd Dalora
go build -o bin/radar ./cmd/radar
cd integrations/desktop
npm ci
npm start
```

Select a trusted Git project from the folder menu. Choose a branch and your agents, describe a task and click **Start task**. Open **Settings** to turn on combined tests and optional repair.

## What happens next?

1. The lead agent proposes one assignment per agent, with a shared contract. Codex leads if you picked it, otherwise Claude Code does.
2. The agents work from the same commit in separate checkouts. Each produces a local commit.
3. Radar checks the combination in a temporary checkout. Tests are opt-in.
4. If diagnostics isolate a failing test to one branch, Dalora can send it back for up to two repair rounds.
5. The lead reviews all changes against your task. Dalora does not automatically merge or push.

For manual work, launch one of the CLIs and open a second session to split the terminal. Agents can exchange notes through a local MCP server.

**Use trusted projects only.** Worktrees share Git metadata. They do not sandbox code. Test commands run with your account permissions. Agent calls can send code to providers and consume quota. Local history stores up to 50 tasks and reports in plaintext. See the [desktop guide](integrations/desktop/README.md) for cleanup, privacy and verification instructions.

## Development and attribution

Run `npm test` from the desktop directory after building Radar. The test suite uses simulated agent responses. The separate `node live-test.cjs` check calls real providers and consumes quota. Claude Code and Antigravity (`agy` 1.6.1) passed it together with real accounts. All three at once have only run with simulated agents so far.

Dalora builds on [Jake-Network/Radar at 723f519](https://github.com/Jake-Network/radar/tree/723f519bd3b40251b4f46095381cf397ab6066e4). This repository includes the upstream engine and its [documentation](RADAR.md). The desktop app lives in [integrations/desktop](integrations/desktop). See the [MIT license](LICENSE) and bundled third-party notices.
