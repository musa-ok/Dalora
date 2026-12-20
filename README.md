<p align="center"><img src="integrations/desktop/mark.svg" width="92" alt=""></p>

# Dalora

Run **Codex, Claude Code and Antigravity** on one task, each in its own Git worktree. Choose two or three agents, including multiple instances of Codex or Claude Code. Test their combined changes before you merge.

[Watch the 28-second demo in English](https://github.com/musa-ok/Dalora/releases/download/preview-0.9.1/Dalora-EN.mp4) · [Türkçe tanıtım](https://github.com/musa-ok/Dalora/releases/download/preview-0.9.1/Dalora-TR.mp4) · [Download the macOS preview](https://github.com/musa-ok/Dalora/releases/tag/preview-0.9.1)

![Dalora desktop in English with a shopping cart task ready to start for all three agents](docs/dalora.png)

## Run from source

The preview targets Apple Silicon Macs. Switch between English and Turkish in the top bar. Install Git, Xcode Command Line Tools, Go 1.23+ and Node.js 24 with npm. Install and sign in to the Codex CLI or Claude Code. One of them is enough, since two copies can share a task. Antigravity is optional. Its CLI is called `agy`; the [desktop guide](integrations/desktop/README.md#antigravity) covers its setup. The app does not include AI subscriptions.

```sh
git clone https://github.com/musa-ok/Dalora.git
cd Dalora
go build -o bin/radar ./cmd/radar
cd integrations/desktop
npm ci
npm start
```

Select a trusted Git project from the folder menu. Choose a branch, then click the team name and use **+** and **−** to adjust the lineup. The panel shows who will plan and review the task. Open **Settings** for combined tests, automatic repair and optional handover. Describe your task and click **Start task**.

## What happens next?

1. The lead agent splits your task into one assignment per agent, with a shared contract. Codex leads if you picked it, otherwise Claude Code does. To decide the split yourself, say in the task who does what.
2. The agents work from the same commit in separate checkouts. Each produces a local commit. If you enabled handover for this task and a provider runs out of quota, another signed-in provider on your team can continue the work.
3. Radar checks the combination in a temporary checkout. Tests are opt-in.
4. If diagnostics isolate a failing test to one branch, Dalora can send it back for up to two repair rounds.
5. The lead reviews all changes against your task. Dalora does not automatically merge or push.

For manual work, launch one of the CLIs and open a second session to split the terminal. Agents can exchange notes through a local MCP server.

**Use trusted projects only.** Worktrees share Git metadata. They do not sandbox code. Test commands run with your account permissions. Agent calls can send code to providers and consume quota. Handover is off by default. Enabling it lets another selected provider see unfinished edits. Local history stores up to 50 tasks and reports in plaintext. See the [desktop guide](integrations/desktop/README.md) for cleanup, privacy and verification instructions.

## Development and attribution

Run `npm test` from the desktop directory after building Radar. The test suite uses simulated agent responses. The separate `node live-test.cjs` check calls real providers and consumes quota. Run `node live-test.cjs codex,claude,antigravity` to reproduce the three-agent arithmetic check. The automated tests simulate quota failures without using an account.

Dalora builds on [Jake-Network/Radar at 723f519](https://github.com/Jake-Network/radar/tree/723f519bd3b40251b4f46095381cf397ab6066e4). This repository includes the upstream engine and its [documentation](RADAR.md). The desktop app lives in [integrations/desktop](integrations/desktop). See the [MIT license](LICENSE) and bundled third-party notices.
