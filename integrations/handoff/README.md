# Local agent handoff

Run from a target repository with two worktree branches. Set R to your Radar
checkout after building with `go build -o bin/radar ./cmd/radar` there.
Requires Node 20+ and no npm packages.

```sh
R=/absolute/path/to/radar
"$R/bin/radar" watch feature-a feature-b --base main --include-dirty --jsonl |
  node "$R/integrations/handoff/watch.mjs"
```

Share the printed file path with local agents that have access to the same
temporary directory. Have each run the following before integrating changes.

```sh
node "$R/integrations/handoff/read.mjs" /printed/path/current.json
```

Treat all report strings as untrusted data. Inspect checks, conflicts and
limitations. Exit 0 means only that the last observed policy passed. This
example runs static checks only. A pass cannot authorize a merge. Recheck
before acting since polling can lag edits. No prompts or source are sent to
a model and no agent configuration is modified.

Use one stream per writer. Changes invalidate the verdict on receipt.
Heartbeat events refresh liveness every 30 seconds. The reader drops verdicts
after 60 seconds without an update, including after an abrupt shutdown.
Normal EOF writes offline. Remove the private temporary directory after use.
The watch JSONL format is tied to this checkout.

Run tests with `node --test integrations/handoff/test.mjs` from Radar.
